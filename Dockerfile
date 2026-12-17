# Multi-stage build for raftkv-server.
#
# Stage 1: build the static-ish release binary.
FROM rust:1.81-bookworm AS builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config protobuf-compiler ca-certificates \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /src
COPY . .
# BUILD_JOBS caps compiler parallelism (e.g. --build-arg BUILD_JOBS=2 on a
# laptop); empty means one job per CPU. Cache mounts speed up rebuilds.
ARG BUILD_JOBS=
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked ${BUILD_JOBS:+-j $BUILD_JOBS} -p raftkv-server -p raftkv-cli \
    && mkdir -p /out \
    && cp target/release/raftkv-server target/release/raftkv-cli /out/

# Stage 2: minimal runtime.
FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates tini \
    && rm -rf /var/lib/apt/lists/*
RUN useradd --system --uid 10001 raftkv
COPY --from=builder /out/raftkv-server /usr/local/bin/raftkv-server
COPY --from=builder /out/raftkv-cli    /usr/local/bin/raftkv-cli
RUN mkdir -p /data && chown raftkv:raftkv /data
USER raftkv
WORKDIR /data
EXPOSE 7001 6379 9100 8080
ENTRYPOINT ["tini", "--", "/usr/local/bin/raftkv-server"]
