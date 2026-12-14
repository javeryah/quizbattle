// QuizBattle CI/CD pipeline
// Checkout -> Unit tests -> SonarQube -> Quality Gate -> Docker build -> Trivy scan -> Push -> Deploy to k3s -> Playwright E2E
//
// Jenkins credentials needed (Manage Jenkins -> Credentials):
//   dockerhub    : Username + password/token for Docker Hub
//   db-password  : Secret text — PostgreSQL password (letters + digits only)
//   sonar-token  : Secret text — SonarQube analysis token
// Jenkins SonarQube server named "sonarqube" (Manage Jenkins -> System), with a token.
// Global environment variables DOCKERHUB_USER and APP_URL.
//
// All of the above is set up as code by Ansible: ansible/playbooks/jenkins-config.yml (JCasC).

pipeline {
    agent any

    environment {
        // DOCKERHUB_USER and APP_URL are Jenkins global environment variables,
        // set by Ansible (jenkins-config.yml), so nothing is hardcoded here.
        BACKEND_IMAGE    = "${env.DOCKERHUB_USER}/quizbattle-backend"
        FRONTEND_IMAGE   = "${env.DOCKERHUB_USER}/quizbattle-frontend"
        PLAYWRIGHT_IMAGE = 'mcr.microsoft.com/playwright:v1.66.0-noble'
        SCANNER_IMAGE    = 'sonarsource/sonar-scanner-cli:latest'
    }

    options {
        timestamps()
        disableConcurrentBuilds()
        buildDiscarder(logRotator(numToKeepStr: '15'))
        timeout(time: 45, unit: 'MINUTES')
    }

    triggers {
        githubPush()   // runs automatically when you push to GitHub (webhook)
    }

    stages {
        stage('Checkout') {
            steps {
                checkout scm
                script {
                    def sha = sh(script: 'git rev-parse --short HEAD', returnStdout: true).trim()
                    env.IMAGE_TAG = "${env.BUILD_NUMBER}-${sha}"
                    currentBuild.displayName = "#${env.BUILD_NUMBER} (${sha})"
                }
                echo "Image tag for this build: ${env.IMAGE_TAG}"
            }
        }

        stage('Install & Unit Test') {
            parallel {
                stage('Backend') {
                    steps {
                        dir('backend') {
                            sh 'npm ci'
                            sh 'npm test'
                            // make coverage paths relative to repo root for SonarQube
                            sh "sed -i 's#^SF:#SF:backend/#' coverage/lcov.info"
                        }
                    }
                    post {
                        always { junit allowEmptyResults: true, testResults: 'backend/reports/junit.xml' }
                    }
                }
                stage('Frontend') {
                    steps {
                        dir('frontend') {
                            sh 'npm ci'
                            sh 'npm run build'
                        }
                    }
                }
            }
        }

        stage('SonarQube Analysis') {
            steps {
                withSonarQubeEnv('sonarqube') {
                    sh '''
                        docker run --rm --network host \
                          -u "$(id -u):$(id -g)" \
                          -e SONAR_HOST_URL="$SONAR_HOST_URL" \
                          -e SONAR_TOKEN="$SONAR_AUTH_TOKEN" \
                          -e SONAR_USER_HOME=/usr/src/.sonar \
                          -v "$WORKSPACE:/usr/src" \
                          "$SCANNER_IMAGE" \
                          -Dsonar.working.directory=/usr/src/.scannerwork \
                          -Dsonar.projectVersion="$IMAGE_TAG"
                    '''
                }
            }
        }

        stage('Quality Gate') {
            steps {
                timeout(time: 5, unit: 'MINUTES') {
                    waitForQualityGate abortPipeline: true
                }
            }
        }

        stage('Build Docker Images') {
            parallel {
                stage('Backend image') {
                    steps {
                        sh 'docker build -t "$BACKEND_IMAGE:$IMAGE_TAG" -t "$BACKEND_IMAGE:latest" backend'
                    }
                }
                stage('Frontend image') {
                    steps {
                        sh 'docker build -t "$FRONTEND_IMAGE:$IMAGE_TAG" -t "$FRONTEND_IMAGE:latest" frontend'
                    }
                }
            }
        }

        stage('Security Scan (Trivy)') {
            steps {
                sh 'mkdir -p reports'
                // 1) Full reports (all HIGH/CRITICAL) for the teacher to read
                sh 'trivy image --scanners vuln --severity HIGH,CRITICAL --format table -o reports/trivy-backend.txt  "$BACKEND_IMAGE:$IMAGE_TAG"'
                sh 'trivy image --scanners vuln --severity HIGH,CRITICAL --format table -o reports/trivy-frontend.txt "$FRONTEND_IMAGE:$IMAGE_TAG"'
                // 2) Misconfigurations in Dockerfiles, Kubernetes YAML and Terraform (IaC scan)
                sh 'trivy config --severity HIGH,CRITICAL --skip-dirs "**/node_modules" --skip-dirs "**/.sonar" --skip-dirs "**/.scannerwork" -o reports/trivy-iac.txt .'
                // 3) Gates — the build FAILS if:
                //    a) a CRITICAL vulnerability that already has a fix is found in an image
                //    b) a secret (API key, private key, token…) is committed in the repo
                sh 'trivy image --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1 "$BACKEND_IMAGE:$IMAGE_TAG"'
                sh 'trivy image --scanners vuln --severity CRITICAL --ignore-unfixed --exit-code 1 "$FRONTEND_IMAGE:$IMAGE_TAG"'
                sh 'trivy fs --scanners secret --skip-dirs "**/node_modules" --skip-dirs "**/.sonar" --skip-dirs "**/.scannerwork" --exit-code 1 .'
            }
            post {
                always { archiveArtifacts artifacts: 'reports/trivy-*.txt', allowEmptyArchive: true }
            }
        }

        stage('Push to Docker Hub') {
            steps {
                withCredentials([usernamePassword(credentialsId: 'dockerhub', usernameVariable: 'DH_USER', passwordVariable: 'DH_PASS')]) {
                    sh 'echo "$DH_PASS" | docker login -u "$DH_USER" --password-stdin'
                    sh '''
                        docker push "$BACKEND_IMAGE:$IMAGE_TAG"
                        docker push "$BACKEND_IMAGE:latest"
                        docker push "$FRONTEND_IMAGE:$IMAGE_TAG"
                        docker push "$FRONTEND_IMAGE:latest"
                    '''
                }
            }
        }

        stage('Deploy to Kubernetes') {
            steps {
                withCredentials([string(credentialsId: 'db-password', variable: 'DB_PASSWORD')]) {
                    sh '''
                        rm -rf build/k8s && mkdir -p build/k8s
                        cp k8s/*.yaml build/k8s/
                        sed -i "s#__BACKEND_IMAGE__#${BACKEND_IMAGE}:${IMAGE_TAG}#"   build/k8s/20-backend.yaml
                        sed -i "s#__FRONTEND_IMAGE__#${FRONTEND_IMAGE}:${IMAGE_TAG}#" build/k8s/30-frontend.yaml
                        sed -i "s#__DB_PASSWORD__#${DB_PASSWORD}#"                     build/k8s/01-secrets.yaml

                        kubectl apply -f build/k8s/
                        rm -f build/k8s/01-secrets.yaml

                        kubectl -n quizbattle rollout status statefulset/postgres --timeout=180s
                        kubectl -n quizbattle rollout status deployment/redis     --timeout=120s
                        kubectl -n quizbattle rollout status deployment/backend   --timeout=300s
                        kubectl -n quizbattle rollout status deployment/frontend  --timeout=180s
                        kubectl -n quizbattle get pods,svc,ingress,hpa -o wide
                    '''
                }
            }
        }

        stage('E2E Tests (Playwright)') {
            steps {
                timeout(time: 3, unit: 'MINUTES') {
                    sh 'until curl -fsS "$APP_URL/api/ready"; do echo "waiting for app…"; sleep 5; done'
                }
                sh '''
                    docker run --rm --ipc=host \
                      -u "$(id -u):$(id -g)" \
                      -e CI=true -e HOME=/tmp \
                      -e BASE_URL="$APP_URL" \
                      -v "$WORKSPACE/e2e:/e2e" -w /e2e \
                      "$PLAYWRIGHT_IMAGE" \
                      sh -c "npm ci && npx playwright test"
                '''
            }
            post {
                always {
                    junit allowEmptyResults: true, testResults: 'e2e/results/junit.xml'
                    publishHTML(target: [
                        reportName: 'Playwright Report',
                        reportDir: 'e2e/playwright-report',
                        reportFiles: 'index.html',
                        keepAll: true,
                        alwaysLinkToLastBuild: true,
                        allowMissing: true
                    ])
                }
                failure {
                    echo 'E2E tests failed — rolling back to the previous version'
                    sh '''
                        kubectl -n quizbattle rollout undo deployment/backend  || true
                        kubectl -n quizbattle rollout undo deployment/frontend || true
                    '''
                }
            }
        }
    }

    post {
        success {
            echo "✅ Deployed ${env.IMAGE_TAG} — open ${env.APP_URL}"
        }
        failure {
            echo '❌ Pipeline failed — check the stage logs above.'
        }
        always {
            sh 'docker logout || true'
            sh 'docker image prune -f || true'
        }
    }
}
