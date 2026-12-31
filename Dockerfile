FROM gcc:14 AS compiler
WORKDIR /build
COPY backend/server.cpp .
RUN g++ -std=c++20 -O2 -pthread -static-libstdc++ -static-libgcc server.cpp -o store
FROM debian:trixie-slim
COPY --from=compiler /build/store /usr/local/bin/store
USER 10001
ENV CONTAINER_BIND=1
EXPOSE 6380
CMD ["store","6380","10000"]
