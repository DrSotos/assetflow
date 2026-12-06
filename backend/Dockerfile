FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /app
COPY pom.xml .
COPY src ./src
RUN --mount=type=cache,target=/root/.m2 mvn -B --no-transfer-progress -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre-alpine
ARG SOURCE_URL
LABEL org.opencontainers.image.source=$SOURCE_URL
RUN addgroup -S assetflow && adduser -S -G assetflow assetflow
WORKDIR /app
COPY --from=build /app/target/assetflow-backend-*.jar /app/app.jar
COPY start.sh /app/start.sh
USER assetflow
EXPOSE 8080
ENTRYPOINT ["/bin/sh", "/app/start.sh"]
