pipeline {
    agent { label 'rxclic-agent' }
    triggers {
        githubPush()
        pollSCM('H/5 * * * *')
    }
    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
        timeout(time: 35, unit: 'MINUTES')
        buildDiscarder(logRotator(numToKeepStr: '20'))
    }
    environment {
        AWS_REGION = 'us-east-1'
        ECR_REGISTRY = '974151821687.dkr.ecr.us-east-1.amazonaws.com'
        ECR_REPOSITORY = 'rxclic'
        SONAR_HOST_URL = 'http://127.0.0.1:9000'
    }
    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    env.IMAGE_TAG = sh(script: 'git rev-parse --short=12 HEAD', returnStdout: true).trim()
                    env.IMAGE_URI = "${ECR_REGISTRY}/${ECR_REPOSITORY}:${IMAGE_TAG}"
                }
            }
        }
        stage('Validate and test') {
            steps {
                sh 'find frontend backend/src -name "*.js" -print0 | xargs -0 -n1 node --check'
                dir('backend') {
                    sh 'npm ci && npm run coverage'
                }
            }
        }
        stage('SonarQube and quality gate') {
            steps {
                script {
                    def scanner = tool 'SonarScanner'
                    withEnv(["SCANNER_HOME=${scanner}"]) {
                        withCredentials([string(credentialsId: 'sonar-token', variable: 'SONAR_TOKEN')]) {
                            sh '"$SCANNER_HOME/bin/sonar-scanner" -Dsonar.qualitygate.wait=true -Dsonar.qualitygate.timeout=600'
                        }
                    }
                }
            }
        }
        stage('Build and scan') {
            steps {
                sh '''
                    set -eu
                    podman build --format docker -t "$IMAGE_URI" .
                    podman save -o release.tar "$IMAGE_URI"
                    trivy image --input release.tar --severity HIGH,CRITICAL --exit-code 1 --no-progress
                '''
            }
        }
        stage('Publish immutable image') {
            steps {
                sh '''#!/bin/bash
                    set -euo pipefail
                    if aws ecr describe-images --repository-name "$ECR_REPOSITORY" --image-ids imageTag="$IMAGE_TAG" >/dev/null 2>lookup.err; then
                        echo "Already published $IMAGE_URI"
                        exit 0
                    fi
                    grep -q ImageNotFoundException lookup.err || { cat lookup.err; exit 1; }
                    auth=$(mktemp -d)
                    trap 'rm -f "$auth/config.json"; rmdir "$auth"' EXIT
                    aws ecr get-login-password | podman login --authfile "$auth/config.json" --username AWS --password-stdin "$ECR_REGISTRY"
                    podman push --authfile "$auth/config.json" "$IMAGE_URI"
                    aws ecr describe-images --repository-name "$ECR_REPOSITORY" --image-ids imageTag="$IMAGE_TAG" --query 'imageDetails[0].imageDigest'
                '''
            }
        }
    }
    post {
        always {
            // Keep shared base layers, but release this build's local image.
            sh 'if [ -n "$IMAGE_URI" ]; then podman image rm --ignore "$IMAGE_URI"; fi'
            cleanWs()
        }
    }
}
