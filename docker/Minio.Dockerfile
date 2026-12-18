FROM golang:1.25.8-alpine@sha256:8e02eb337d9e0ea459e041f1ee5eece41cbb61f1d83e7d883a3e2fb4862063fa AS build
ENV CGO_ENABLED=0 GOMAXPROCS=4
RUN go install -trimpath github.com/minio/mc@v0.0.0-20251106162529-77f82e18b540
RUN for attempt in 1 2 3; do \
    go install -trimpath github.com/minio/minio@v0.0.0-20260212201848-7aac2a2c5b7c && exit 0; \
    sleep 3; done; exit 1

FROM alpine:3.23.3@sha256:25109184c71bdad752c8312a8623239686a9a2071e8825f20acb8f2198c3f659
RUN apk add --no-cache ca-certificates curl
COPY --from=build /go/bin/minio /go/bin/mc /usr/local/bin/
USER 10001:10001
ENTRYPOINT ["minio"]
