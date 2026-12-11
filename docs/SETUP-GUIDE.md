# QuizBattle: step-by-step setup guide (zero se deploy tak)

> Is guide ko upar se neeche follow karo. Har step ke end mein ✅ check hai, uske baad hi agla step karo.
> Andaza: pehli dafa poora setup **2–3 ghante**.

---

## Step 0: Laptop par ye cheezen install karo

| Tool | Kyun | Install |
|---|---|---|
| Git | code GitHub par push karna | https://git-scm.com |
| AWS CLI v2 | AWS se connect | https://aws.amazon.com/cli/ |
| Terraform | EC2 banana (IaC) | https://developer.hashicorp.com/terraform/install |
| Ansible | servers configure karna | `pip install ansible` ya `sudo apt install ansible` |
| VS Code | code dekhna aur edit karna | https://code.visualstudio.com |
| Docker Desktop *(optional)* | laptop par app chalana | https://docker.com |

> ⚠️ **Windows users:** Ansible Windows par directly nahi chalta. Pehle **WSL2 (Ubuntu)** install karo (`wsl --install` PowerShell admin mein), phir Terraform, Ansible aur AWS CLI **WSL ke andar** install karo, aur saari commands wahi chalao.

Accounts bhi chahiye: **GitHub**, **Docker Hub** (free), aur **AWS** (tumhare credits wala).

✅ `git --version`, `aws --version`, `terraform -version`, `ansible --version` sab chal rahe hon.

---

## Step 1: Code GitHub par daalo (VCS)

1. GitHub par naya repo banao: `quizbattle`. **Public** rakho (Jenkins ke liye aasaan hai).
2. Zip extract karo, folder mein terminal kholo:

```bash
cd quizbattle
git init -b main
git add .
git commit -m "Initial commit: QuizBattle app + DevOps setup"
git remote add origin https://github.com/<your-username>/quizbattle.git
git push -u origin main
```

3. **Teacher ke liye VCS acha dikhane ke liye:** har naya kaam alag branch mein karo aur Pull Request se merge karo:

```bash
git checkout -b feature/grafana-dashboard
# ... changes ...
git commit -am "Add Grafana dashboard"
git push -u origin feature/grafana-dashboard
# GitHub par Pull Request bana kar main mein merge karo
```

✅ GitHub par saari files nazar aa rahi hon.

---

## Step 2 (optional): Laptop par app chala kar dekho

```bash
docker compose up --build
```

Browser mein http://localhost:8080 kholo. Ek tab mein **Host a game**, aur doosre tab ya phone mein PIN daal kar join karo.

---

## Step 3: AWS setup

1. AWS Console → **IAM** → Users → Create user (`quizbattle-admin`) → *Attach policies directly* → `AdministratorAccess` (class project ke liye theek hai).
2. User kholo → *Security credentials* → **Create access key** → *CLI* → Access key aur Secret copy karo.
3. Laptop par:

```bash
aws configure
# Access Key ID:     <paste>
# Secret Access Key: <paste>
# Default region:    ap-south-1
# Output format:     json
aws sts get-caller-identity     # account number aana chahiye
```

4. **Credits bachane ke liye budget alert lagao:** Billing → Budgets → Create budget → *Zero spend* ya $10 → apni email daal do.

5. SSH key banao:

```bash
ssh-keygen -t ed25519 -f ~/.ssh/quizbattle -N ""
```

✅ `aws sts get-caller-identity` kaam kar raha ho aur `~/.ssh/quizbattle.pub` file maujood ho.

---

## Step 4: Terraform se servers banao (IaC)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Optional: my_ip_cidr mein apni IP daalo (https://checkip.amazonaws.com) + "/32"
terraform init
terraform plan      # dikhayega kya banega (teacher ko ye output dikhana)
terraform apply     # "yes" likho
```

Ye 2 servers banata hai (**m7i-flex.large**, 2 vCPU / 8 GB, free-tier eligible):
- `quizbattle-ci-server`: Jenkins, SonarQube, Trivy
- `quizbattle-app-server`: Kubernetes (k3s), app, Prometheus, Grafana

End mein IPs aur URLs print honge. **Inhein note kar lo.** Terraform ne `ansible/inventory.ini` bhi khud bana di hai.

> Agar error aaye ke `m7i-flex.large` allowed nahi: AWS Console → EC2 → Instance types mein *Free tier eligible* filter lagao aur `terraform.tfvars` mein koi aur 8 GB wala type likho.

✅ `terraform output` IPs dikha raha ho.

---

## Step 5: Ansible se sab install karo (Config Management)

```bash
cd ../ansible
ansible all -m ping          # dono servers "pong" dein
ansible-playbook site.yml    # ~15-25 minute lagenge
```

Ye kya karta hai:
- **Dono servers:** updates, swap, timezone
- **App server:** k3s Kubernetes, Helm, Prometheus + Grafana + Alertmanager, dashboard + alerts
- **CI server:** Docker, Java, Jenkins, Node.js, kubectl, Trivy, SonarQube; Jenkins ko Kubernetes ka access (kubeconfig)

End mein output mein **Jenkins initial password** aur URLs aayenge. **Copy kar lo.**

> Playbook dobara chalana safe hai (idempotent). Ye bhi teacher ko batane wali baat hai.

✅ Browser mein `http://<CI_IP>:8080` (Jenkins) aur `http://<APP_IP>:30300` (Grafana) khul rahe hon.
SonarQube start hone mein 2–3 minute lagte hain: `http://<CI_IP>:9000`

---

## Step 6: SonarQube setup (one-time)

1. `http://<CI_IP>:9000` → login `admin` / `admin` → naya password set karo.
2. **Token:** upar right avatar → *My Account* → *Security* → Generate token (name: `jenkins`, type: *Global Analysis Token*) → **copy**.
3. **Webhook** (taake Jenkins ko Quality Gate ka result mile): *Administration* → *Configuration* → *Webhooks* → Create
   - Name: `jenkins`
   - URL: `http://<CI_PRIVATE_IP>:8080/sonarqube-webhook/`
   - `CI_PRIVATE_IP` = `terraform output ci_private_ip`

✅ Token copy ho chuka ho aur webhook list mein nazar aa raha ho.

---

## Step 7: Jenkins setup (one-time)

> ⭐ **Aasaan tareeqa (recommended): Jenkins Configuration as Code.** 7.1 se 7.6 tak ke saare browser clicks ki jagah ye ek command chalao (ansible folder se):
>
> ```bash
> ansible-playbook playbooks/jenkins-config.yml
> ```
>
> Ye poochega: naya Jenkins admin password, Docker Hub username + access token, SonarQube token aur DB password. Phir plugins install karta hai, setup wizard skip karta hai, credentials aur SonarQube connection banata hai, aur `quizbattle` pipeline job bhi bana deta hai (`DOCKERHUB_USER` aur `APP_URL` bhi Jenkins mein set ho jate hain, Jenkinsfile edit nahi karni). Uske baad seedha **7.7** par jao. Login: `admin` + jo password diya.
>
> Neeche wale manual steps sirf samajhne ke liye hain, ya agar script na chale.

### 7.1 Unlock
`http://<CI_IP>:8080` → Ansible wala initial password paste karo → **Install suggested plugins** → admin user banao.

### 7.2 Extra plugins
*Manage Jenkins* → *Plugins* → *Available*, aur ye install karo:
- **SonarQube Scanner**
- **HTML Publisher**
- **Pipeline: Stage View** (agar pehle se na ho)

Install ke baad Jenkins restart karo.

### 7.3 Credentials
*Manage Jenkins* → *Credentials* → *System* → *Global* → **Add Credentials**:

| Kind | ID | Value |
|---|---|---|
| Username with password | `dockerhub` | Docker Hub username + **access token** (Docker Hub → Account settings → Personal access tokens) |
| Secret text | `db-password` | koi bhi password, **sirf letters aur numbers** (e.g. `QuizDb2026Secure`) |
| Secret text | `sonar-token` | SonarQube wala token |

### 7.4 SonarQube server connect karo
*Manage Jenkins* → *System* → **SonarQube servers** → Add:
- Name: `sonarqube` (exactly yahi naam)
- Server URL: `http://localhost:9000`
- Server authentication token: `sonar-token`

Save karo.

### 7.5 Docker Hub username aur app IP Jenkins mein daalo
Jenkinsfile mein koi username ya IP hardcoded nahi hai. Ye Jenkins ke global environment variables se aate hain:
*Manage Jenkins* → *System* → *Global properties* → ✅ **Environment variables** → Add:

| Name | Value |
|---|---|
| `DOCKERHUB_USER` | apna Docker Hub username |
| `APP_URL` | `http://<APP_IP>` |

Save karo.

### 7.6 Pipeline job banao
*New Item* → name `quizbattle` → **Pipeline** → OK
- *Triggers*: ✅ **GitHub hook trigger for GITScm polling**
- *Pipeline*: Definition = **Pipeline script from SCM** → SCM = Git → Repository URL = apne repo ka URL → Branch = `*/main` → Script Path = `Jenkinsfile`
- Save karo.

### 7.7 GitHub webhook (auto-trigger on push)
GitHub repo → *Settings* → *Webhooks* → Add webhook
- Payload URL: `http://<CI_IP>:8080/github-webhook/`
- Content type: `application/json`
- Event: *Just the push event*

### 7.8 Pehla build
Job kholo → **Build Now**. Pehla build 10–15 minute le sakta hai, kyunki Docker images aur Trivy DB download hote hain.

✅ Saare stages green hon aur `http://<APP_IP>` par QuizBattle khul jaye. 🎉

---

## Step 8: Sab check karo

| Kya | Kahan |
|---|---|
| App | `http://<APP_IP>` |
| Jenkins pipeline | `http://<CI_IP>:8080/job/quizbattle/` |
| SonarQube report | `http://<CI_IP>:9000/dashboard?id=quizbattle` |
| Trivy reports | Jenkins build → *Build Artifacts* → `reports/trivy-*.txt` |
| Playwright report | Jenkins build → *Playwright Report* (left menu) |
| Grafana | `http://<APP_IP>:30300` → Dashboards → **QuizBattle — Live Overview** |
| Prometheus targets | `http://<APP_IP>:30900/targets` (quizbattle backend **UP**) |
| Alerts | `http://<APP_IP>:30900/alerts` |

Laptop se Kubernetes dekhna:

```bash
export KUBECONFIG=$PWD/ansible/files/kubeconfig-laptop
kubectl get pods -n quizbattle
kubectl get hpa -n quizbattle
```

---

## Step 9: Teacher ke saamne demo script (10–12 min)

1. **Architecture** (README ka diagram): 2 servers, kya kahan chal raha hai.
2. **Terraform:** `terraform plan` chala kar dikhao ke koi change nahi (infra code se match karta hai). `main.tf` mein security groups explain karo.
3. **Ansible:** `ansible-playbook site.yml` dobara chalao. Zyada tar tasks `ok` aayenge, kyunki jo pehle se installed hai woh dobara install nahi hota (idempotency). Sirf Helm/kubectl apply wale tasks `changed` dikhate hain.
4. **Live CI/CD:** VS Code mein koi chhoti change karo (e.g. `Home.jsx` mein heading ka text), commit + push karo. Jenkins khud start ho jayega. Stage view dikhao.
5. Build chal raha ho to beech mein **SonarQube dashboard** aur **Trivy report** dikhao.
6. **Kubernetes:** `kubectl get pods -n quizbattle`. Phir self-healing dikhao:
   ```bash
   kubectl delete pod -n quizbattle -l app=backend --wait=false
   kubectl get pods -n quizbattle -w     # naye pods khud ban jayenge
   ```
7. **Poori class quiz khele** 🎮: projector par Host screen, sab phone se `http://<APP_IP>` par PIN daal kar join karein. Saath Grafana dashboard kholo, *Players online* aur *Answers per second* live upar jayenge.
8. **Testing:** Playwright report dikhao. Ek test 3 browsers (host + 2 players) mein poora game khelta hai.
9. **Quality gate demo (bonus):** ek unit test jaan boojh kar fail karo, push karo. Pipeline test stage par ruk jayegi aur deploy nahi hoga. Phir fix karke push karo.

---

## Step 10: Credits bachao 💰

- Kaam na ho raha ho to **dono instances Stop** kar do (EC2 → Instances → Stop). Elastic IP ki wajah se IP same rahegi. Start karne ke 2–3 minute baad sab wapas chal jayega.
- Project check ho jaye to sab delete:
  ```bash
  cd terraform && terraform destroy
  ```

---

## Troubleshooting

| Problem | Solution |
|---|---|
| SonarQube nahi khul raha | CI server par `docker logs sonarqube`. 2–3 min wait karo. Memory issue ho to `sudo docker restart sonarqube` |
| SonarQube webhook: `Invalid URL ... private network addresses` | *Administration → Configuration → General → Webhooks* mein **Allowed addresses** = `<CI_PRIVATE_IP>`, ya API se: `curl -u admin:<pass> -X POST http://<CI_IP>:9000/api/settings/set -d key=sonar.validateWebhooks.allowedAddresses -d values=<CI_PRIVATE_IP>` |
| WiFi par port 9000 block hai | SonarQube port 80 par bhi chalta hai: `http://<CI_IP>` |
| Quality Gate stage atka hua hai | SonarQube webhook URL check karo (private IP + `/sonarqube-webhook/` end mein `/` ke saath) |
| `permission denied ... docker.sock` | CI server par `sudo systemctl restart jenkins` |
| Pods `ImagePullBackOff` | Docker Hub par repos **public** hon aur `DOCKERHUB_USER` sahi ho |
| Backend pods `CrashLoopBackOff` | `kubectl logs -n quizbattle deploy/backend`. Agar DB password badla hai: `kubectl delete pvc -n quizbattle data-postgres-0` aur `kubectl delete pod -n quizbattle postgres-0` (data reset hoga) |
| App khulti hai par game join nahi hota | `kubectl get pods -n quizbattle`. Redis aur backend `Running` hon |
| Grafana dashboard nazar nahi aa raha | `kubectl get cm -n monitoring quizbattle-dashboard`. Grafana mein Dashboards → search "QuizBattle" |
| Trivy stage CRITICAL vuln par fail | Report parho. Base image update karo (`docker build --pull`) ya dependency update karo. Yahi Trivy ka kaam hai |
| `terraform apply` mein instance type error | Free plan mein sirf free-tier eligible types chalte hain. Step 4 ka note dekho |
