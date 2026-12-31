"""Run the real server on an ephemeral port. Standard library only."""
from concurrent.futures import ThreadPoolExecutor
import socket
import subprocess
import sys
import time

server = subprocess.Popen([sys.argv[1], '0', '2'], stdout=subprocess.PIPE, text=True)
try:
    port = int(server.stdout.readline())
    def batch(*commands):
        with socket.create_connection(('127.0.0.1', port), timeout=5) as client:
            with client.makefile('rb') as stream:
                client.sendall(('\n'.join(commands)+'\n').encode())
                return [stream.readline().decode().strip() for _ in commands]
    assert batch('SET a x','SET b y','GET a','SET c z','GET b') == ['OK','OK','VALUE x','OK','MISS']
    assert batch('SET t 2 25','SET a bad -1') == ['OK','ERR ttl']
    time.sleep(.06)
    assert batch('GET t') == ['MISS']
    assert batch('SET lock free') == ['OK']
    with ThreadPoolExecutor(12) as pool:
        replies = list(pool.map(lambda i: batch(f'CAS lock free token{i}')[0],range(12)))
    assert replies.count('OK') == 1 and replies.count('CONFLICT') == 11
    assert batch('x'*4097) == ['ERR too long']
    start=time.perf_counter()
    assert batch(*(['GET lock']*1000)) == [batch('GET lock')[0]]*1000
    print('TCP checks passed. 1,000 pipelined reads in %.2f ms' % ((time.perf_counter()-start)*1000))
finally:
    server.terminate()
    server.wait(timeout=5)
