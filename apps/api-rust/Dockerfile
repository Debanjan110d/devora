FROM rust:1-slim AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock* ./
COPY migrations ./migrations
COPY src ./src
COPY api ./api
RUN cargo build --release --bin devora-api

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y ca-certificates && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/devora-api /usr/local/bin/devora-api
EXPOSE 8080
CMD ["devora-api"]
