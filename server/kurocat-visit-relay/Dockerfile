FROM rust:1-slim-bookworm AS builder

WORKDIR /src
COPY Cargo.toml Cargo.lock ./
COPY src ./src
RUN cargo build --release --locked

FROM debian:bookworm-slim

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/* \
    && useradd -r -u 10001 -m -s /usr/sbin/nologin relay \
    && mkdir -p /data \
    && chown -R relay:relay /data

COPY --from=builder /src/target/release/kurocat-visit-relay /usr/local/bin/kurocat-visit-relay

USER relay
WORKDIR /data

ENV BIND_ADDR=0.0.0.0:8787 \
    WS_PATH=/ws/visit \
    PERSIST_PATH=/data/relay-state.json \
    RUST_LOG=kurocat_visit_relay=info,info

EXPOSE 8787
VOLUME ["/data"]

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
    CMD curl -fsS http://127.0.0.1:8787/health >/dev/null || exit 1

ENTRYPOINT ["/usr/local/bin/kurocat-visit-relay"]
