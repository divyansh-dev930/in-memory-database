// A bounded Linux TCP store. One command and one response per LF-terminated
// line.
#include <arpa/inet.h>
#include <atomic>
#include <chrono>
#include <cstdio>
#include <cstdlib>
#include <iostream>
#include <list>
#include <mutex>
#include <sstream>
#include <string>
#include <sys/socket.h>
#include <thread>
#include <unistd.h>
#include <unordered_map>
#include <vector>
using namespace std;
using Clock = chrono::steady_clock;
class Store {
  struct Entry {
    string value;
    Clock::time_point until;
    list<string>::iterator pos;
  };
  list<string> order;
  unordered_map<string, Entry> entries;
  mutex guard;
  size_t capacity, hits = 0, misses = 0, evicted = 0;
  void erase(const string &key) {
    order.erase(entries.at(key).pos);
    entries.erase(key);
  }

public:
  explicit Store(size_t cap) : capacity(cap) {}
  string execute(const string &line) {
    istringstream in(line);
    vector<string> t;
    for (string w; in >> w;)
      t.push_back(w);
    if (t.empty())
      return "ERR syntax";
    auto op = t[0];
    lock_guard<mutex> lock(guard);
    const auto now = Clock::now();
    if (op == "STATS" && t.size() == 1) {
      return "keys=" + to_string(entries.size()) + " hits=" + to_string(hits) +
             " misses=" + to_string(misses) +
             " evictions=" + to_string(evicted);
    }
    if (t.size() < 2 || t[1].size() > 128)
      return "ERR syntax";
    auto key = t[1];
    auto it = entries.find(key);
    if (it != entries.end() && it->second.until <= now) {
      erase(key);
      it = entries.end();
    }
    if (op == "GET" && t.size() == 2) {
      if (it == entries.end()) {
        misses++;
        return "MISS";
      }
      hits++;
      order.splice(order.end(), order, it->second.pos);
      return "VALUE " + it->second.value;
    }
    if (op == "DEL" && t.size() == 2) {
      if (it == entries.end())
        return "MISS";
      erase(key);
      return "OK";
    }
    if (op == "CAS" && t.size() == 4) {
      if (it == entries.end() || it->second.value != t[2])
        return "CONFLICT";
      it->second.value = t[3];
      order.splice(order.end(), order, it->second.pos);
      return "OK";
    }
    if (op != "SET" || (t.size() != 3 && t.size() != 4))
      return "ERR syntax";
    long ttl = 0;
    if (t.size() == 4) {
      try {
        size_t n;
        ttl = stol(t[3], &n);
        if (n != t[3].size() || ttl < 0 || ttl > 86400000)
          return "ERR ttl";
      } catch (...) {
        return "ERR ttl";
      }
    }
    if (it != entries.end())
      erase(key);
    if (entries.size() == capacity) {
      for (auto i = entries.begin(); i != entries.end();) {
        if (i->second.until <= now) {
          order.erase(i->second.pos);
          i = entries.erase(i);
        } else
          ++i;
      }
      if (entries.size() == capacity) {
        auto first = order.front();
        erase(first);
        evicted++;
      }
    }
    order.push_back(key);
    entries.emplace(key, Entry{t[2],
                               ttl ? now + chrono::milliseconds(ttl)
                                   : Clock::time_point::max(),
                               prev(order.end())});
    return "OK";
  }
};
bool sendLine(int fd, string s) {
  s += '\n';
  size_t i = 0;
  while (i < s.size()) {
    auto n = send(fd, s.data() + i, s.size() - i, MSG_NOSIGNAL);
    if (n <= 0)
      return false;
    i += n;
  }
  return true;
}
void serve(Store &store, int fd) {
  timeval tv{15, 0};
  setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &tv, sizeof(tv));
  setsockopt(fd, SOL_SOCKET, SO_SNDTIMEO, &tv, sizeof(tv));
  string line;
  char buf[2048];
  for (;;) {
    auto n = recv(fd, buf, sizeof buf, 0);
    if (n <= 0)
      return;
    for (int i = 0; i < n; i++) {
      if (buf[i] == '\n') {
        if (!sendLine(fd, store.execute(line)))
          return;
        line.clear();
      } else if (line.size() >= 4096) {
        sendLine(fd, "ERR too long");
        return;
      } else
        line += buf[i];
    }
  }
}
int main(int argc, char **argv) {
  int port = argc > 1 ? atoi(argv[1]) : 6380,
      cap = argc > 2 ? atoi(argv[2]) : 10000;
  if (cap < 1 || cap > 100000 || port < 0 || port > 65535)
    return 1;
  Store store(cap);
  int listener = socket(AF_INET, SOCK_STREAM, 0);
  int yes = 1;
  setsockopt(listener, SOL_SOCKET, SO_REUSEADDR, &yes, sizeof yes);
  sockaddr_in addr{};
  addr.sin_family = AF_INET;
  addr.sin_port = htons(port);
  addr.sin_addr.s_addr =
      htonl(getenv("CONTAINER_BIND") ? INADDR_ANY : INADDR_LOOPBACK);
  if (bind(listener, reinterpret_cast<sockaddr *>(&addr), sizeof addr) ||
      listen(listener, 64)) {
    perror("listen");
    return 1;
  }
  socklen_t len = sizeof addr;
  getsockname(listener, reinterpret_cast<sockaddr *>(&addr), &len);
  cout << ntohs(addr.sin_port) << endl;
  vector<thread> pool;
  for (int i = 0; i < 16; i++)
    pool.emplace_back([&] {
      for (;;) {
        int fd = accept(listener, nullptr, nullptr);
        if (fd < 0)
          continue;
        serve(store, fd);
        close(fd);
      }
    });
  for (auto &thread : pool)
    thread.join();
}
