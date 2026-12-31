#!/bin/bash

set -euo pipefail

export DEBIAN_FRONTEND=noninteractive

apt-get update

apt-get install -y \
    docker.io \
    docker-compose-v2 \
    git \
    curl \
    unzip \
    jq \
    openssl

systemctl enable --now docker

# SonarQube system requirements

cat > /etc/sysctl.d/99-sonarqube.conf <<EOF
vm.max_map_count=524288
fs.file-max=131072
EOF

sysctl --system

# Create application directory

mkdir -p /opt/ci-tools
cd /opt/ci-tools

# Generate database password

umask 077

echo "SONAR_DB_PASSWORD=$(openssl rand -hex 32)" > .env

# Create Docker Compose configuration

cat > docker-compose.yaml <<'EOF'
services:

  jenkins:
    image: jenkins/jenkins:lts-jdk21
    container_name: jenkins
    restart: unless-stopped

    ports:
      - "8080:8080"

    volumes:
      - jenkins_data:/var/jenkins_home

  postgres:
    image: postgres:16-alpine
    container_name: sonar-postgres
    restart: unless-stopped

    environment:
      POSTGRES_USER: sonar
      POSTGRES_PASSWORD: ${SONAR_DB_PASSWORD}
      POSTGRES_DB: sonarqube

    volumes:
      - postgres_data:/var/lib/postgresql/data

    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U sonar -d sonarqube"]
      interval: 10s
      timeout: 5s
      retries: 10

  sonarqube:
    image: sonarqube:community
    container_name: sonarqube
    restart: unless-stopped

    depends_on:
      postgres:
        condition: service_healthy

    environment:
      SONAR_JDBC_URL: jdbc:postgresql://postgres:5432/sonarqube
      SONAR_JDBC_USERNAME: sonar
      SONAR_JDBC_PASSWORD: ${SONAR_DB_PASSWORD}

    ports:
      - "9000:9000"

    ulimits:
      nofile:
        soft: 131072
        hard: 131072
      nproc: 8192

    volumes:
      - sonar_data:/opt/sonarqube/data
      - sonar_logs:/opt/sonarqube/logs
      - sonar_extensions:/opt/sonarqube/extensions

volumes:
  jenkins_data:
  postgres_data:
  sonar_data:
  sonar_logs:
  sonar_extensions:
EOF

docker compose up -d

echo "CI server installation completed"