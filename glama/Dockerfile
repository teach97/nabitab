# Glama(https://glama.ai/mcp/servers) 검사용 이미지입니다.
# Glama는 MCP 서버가 시작되고 도구 목록 요청에 응답하는지만 확인합니다.
# 실제 사용에는 크롬과 Nabitab 확장이 필요하므로, 이 이미지는 검사 외의 용도로 쓰지 않습니다.
FROM rust:1-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends git ca-certificates && rm -rf /var/lib/apt/lists/*
RUN git clone --depth 1 https://github.com/teach97/nabitab.git /src
WORKDIR /src
RUN cargo build --release

FROM debian:bookworm-slim
# 이전 MCP 서버가 살아 있는지 확인할 때 ps를 씁니다.
RUN apt-get update && apt-get install -y --no-install-recommends procps && rm -rf /var/lib/apt/lists/*
COPY --from=build /src/target/release/nabitab /usr/local/bin/nabitab
ENTRYPOINT ["nabitab", "mcp"]
