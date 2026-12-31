pipeline {

    agent {
        label 'rxclic-agent'
    }

    environment {
        AWS_REGION = 'us-east-1'
        ECR_REGISTRY = '974151821687.dkr.ecr.us-east-1.amazonaws.com'
        ECR_REPOSITORY = 'rxclic'
    }

    options {
        disableConcurrentBuilds()
        skipDefaultCheckout(true)
    }

    stages {

        stage('Checkout') {
            steps {
                checkout scm

                script {
                    env.IMAGE_TAG = sh(
                        script: 'git rev-parse --short=12 HEAD',
                        returnStdout: true
                    ).trim()

                    env.IMAGE_URI =
                        "${ECR_REGISTRY}/${ECR_REPOSITORY}:${IMAGE_TAG}"
                }
            }
        }

        stage('Install Dependencies') {
            steps {
                dir('backend') {
                    sh 'npm ci'
                }
            }
        }

        stage('Code Validation') {
            steps {
                sh '''
                    find frontend backend/src \
                    -name "*.js" -print0 |
                    xargs -0 -n1 node --check
                '''
            }
        }

        stage('Unit Tests and Coverage') {
            steps {
                dir('backend') {
                    sh 'npm run coverage'
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                script {
                    def scannerHome = tool 'SonarScanner'

                    withSonarQubeEnv('SonarQube') {
                        sh """
                            ${scannerHome}/bin/sonar-scanner
                        """
                    }
                }
            }
        }

        stage('Quality Gate') {
            steps {
                timeout(time: 10, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }

        stage('Docker Build') {
            steps {
                sh '''
                    docker build -t "$IMAGE_URI" .
                '''
            }
        }

        stage('Trivy Security Scan') {
            steps {
                sh '''
                    trivy image \
                      --severity HIGH,CRITICAL \
                      --exit-code 1 \
                      "$IMAGE_URI"
                '''
            }
        }

        stage('Push to Amazon ECR') {
            steps {
                sh '''
                    set -eu

                    aws ecr get-login-password \
                      --region "$AWS_REGION" |
                    docker login \
                      --username AWS \
                      --password-stdin "$ECR_REGISTRY"

                    docker push "$IMAGE_URI"
                '''
            }
        }
    }

    post {
        success {
            echo "Image pushed: ${env.IMAGE_URI}"
        }

        failure {
            echo 'CI pipeline failed'
        }

        always {
            sh 'docker logout "$ECR_REGISTRY" || true'
            cleanWs()
        }
    }
}