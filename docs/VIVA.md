# Viva preparation: common questions aur unke jawab

## General
**Q: Project kya hai?**
QuizBattle ek real-time multiplayer quiz app hai (Kahoot jaisa). Asal focus uske around poori DevOps pipeline hai: code push hote hi test, scan, build aur deploy sab automatically hota hai.

**Q: Do EC2 kyun, ek kyun nahi?**
Separation of concerns. CI server (Jenkins, SonarQube) builds ke waqt bohot CPU aur RAM leta hai. Production app alag server par hai, taake build ki wajah se app slow na ho. Real companies mein bhi CI aur production alag hote hain.

## 1. Git / GitHub
**Q: Git aur GitHub mein farq?** Git version control tool hai jo laptop par chalta hai. GitHub Git repos ki online hosting hai, jismein PRs aur webhooks milte hain.
**Q: Branching strategy?** `main` hamesha deployable rehti hai. Har feature `feature/...` branch par banta hai aur Pull Request se merge hota hai.
**Q: Webhook kya hai?** GitHub push hone par Jenkins ke URL par HTTP request bhejta hai, jis se build automatically start hota hai.

## 2. Docker
**Q: Multi-stage build kyun?** Pehla stage build karta hai (npm, dev deps). Final image mein sirf runtime cheezen jaati hain, is liye image chhoti aur zyada secure hoti hai.
**Q: Container mein root kyun nahi?** Agar app hack ho jaye to attacker ko root access na mile. Backend `node` user aur frontend `nginx` (unprivileged) user se chalta hai.
**Q: Image vs container?** Image read-only template hai. Container us image ka chalta hua instance hai.

## 3. Kubernetes
**Q: k3s kyun, EKS kyun nahi?** k3s certified, lightweight Kubernetes hai jo ek EC2 par chal jata hai. EKS ka control plane alag se paid hai aur credits jaldi khatam karta.
**Q: Deployment vs StatefulSet?** Backend aur frontend stateless hain, is liye Deployment. PostgreSQL ko stable identity aur persistent disk chahiye, is liye StatefulSet + PersistentVolumeClaim.
**Q: Readiness vs liveness probe?** Readiness: kya pod traffic lene ke liye tayyar hai (DB aur Redis connected hain?). Liveness: kya process zinda hai; agar nahi, Kubernetes container restart kar deta hai.
**Q: HPA?** Horizontal Pod Autoscaler. CPU 70% se upar jaye to backend pods 2 se 5 tak barh jaate hain.
**Q: Zero-downtime deploy kaise?** RollingUpdate mein `maxUnavailable: 0` hai. Naya pod ready hone ke baad hi purana band hota hai.
**Q: Multiple backend pods mein game state kaise share hoti hai?** Game state Redis mein hai, aur Socket.IO Redis adapter ek pod ka event baaki pods tak pohnchata hai. Websocket-only transport ki wajah se sticky sessions ki zaroorat nahi.

## 4. Terraform & Ansible
**Q: Terraform vs Ansible?** Terraform infrastructure **banata** hai (EC2, firewall, IP), yani provisioning ya IaC. Ansible bane hue servers ke **andar** software install aur configure karta hai, yani config management. Dono saath kaam karte hain: Terraform Ansible ki inventory file khud generate karta hai.
**Q: Terraform state?** `terraform.tfstate` mein real resources ka record hota hai. Ismein secrets ho sakte hain, is liye ye Git mein commit nahi hoti (`.gitignore`). Team mein ise S3 remote backend mein rakhte hain.
**Q: Idempotency?** Playbook kitni dafa bhi chalao, result same rahega. Jo pehle se installed hai woh dobara nahi hota.
**Q: Ansible agent?** Agentless hai. SSH se connect karta hai, servers par kuch install nahi karna parta.

## 5. Jenkins CI/CD
**Q: Pipeline stages?** Checkout → Unit tests → SonarQube → Quality Gate → Docker build → Trivy → Push → Deploy → Playwright E2E → failure par rollback.
**Q: CI vs CD?** CI: har push par code build aur test hota hai. CD: tested code automatically production (Kubernetes) par deploy hota hai.
**Q: Image tag build number + commit SHA kyun, `latest` kyun nahi?** Har deploy traceable hota hai (kaunsa commit chal raha hai), aur rollback exact version par ho sakta hai.
**Q: Secrets kahan hain?** Jenkins Credentials mein (Docker Hub token, DB password). Jenkinsfile mein koi password nahi hai.

## 6. Testing
**Q: Unit vs E2E?** Unit tests chhote functions ko alag test karte hain (scoring, validation, API), aur ye fast hain. E2E (Playwright) asli browser mein deployed app par poora user flow test karta hai.
**Q: E2E fail ho to?** Pipeline `kubectl rollout undo` se pichla version wapas le aati hai, yani automatic rollback.

## 7. Monitoring
**Q: Prometheus vs Grafana?** Prometheus har 15 second baad `/metrics` endpoint se numbers collect (scrape) karta hai aur time-series DB mein store karta hai. Grafana un numbers ke graphs aur dashboards banata hai.
**Q: Custom metrics?** Players online, live games, answers (correct/wrong), API latency, games created. Ye `prom-client` library se expose hote hain.
**Q: ServiceMonitor?** Prometheus Operator ka resource jo batata hai kaunsi service scrape karni hai.
**Q: Alerts?** Backend down, 5% se zyada errors, slow API (p95 > 500ms), aur pod baar baar restart.

## 8. Security
**Q: SonarQube kya check karta hai?** Code quality: bugs, code smells, security hotspots, duplication aur test coverage. Quality Gate fail ho to pipeline ruk jaati hai.
**Q: Trivy kya check karta hai?** (1) Docker images mein OS aur npm packages ki known CVEs, (2) Dockerfile, K8s YAML aur Terraform ki misconfigurations, (3) repo mein galti se commit hue secrets.
**Q: Tool versions pin kyun kiye?** Supply-chain security. March 2026 mein khud Trivy ka v0.69.4 release hack ho gaya tha (malicious version publish hua). Pinned version se aisa bad release automatically install nahi hota.
**Q: Aur security measures?** Non-root containers, `readOnlyRootFilesystem`, dropped Linux capabilities, encrypted EBS disks, IMDSv2, aur host actions ke liye secret token.
**Q: SSH aur Kubernetes API kis ke liye khule hain?** Abhi `my_ip_cidr = "0.0.0.0/0"` hai, yani ye ports har IP se khulte hain, lekin andar jane ke liye SSH key ya Kubernetes certificate zaroori hai. Production mein `terraform.tfvars` mein `my_ip_cidr` ko sirf apni IP (`/32`) par set karenge.
