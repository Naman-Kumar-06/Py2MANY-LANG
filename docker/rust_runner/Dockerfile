FROM rust:1.78-slim

WORKDIR /app

CMD ["/bin/sh", "-c", "cp /src/source.rs /tmp/source.rs && rustc -o /tmp/program /tmp/source.rs && /tmp/program"]
