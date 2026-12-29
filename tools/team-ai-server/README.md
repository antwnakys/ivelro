# IVELRO team AI server (Azure + Tailscale + Mistral)

A shared AI assistant for the team, so we can test and demo without anyone's computer staying on.
Haris's idea (29 December 2026).

- **Chat app:** Open WebUI (the same one as `tools/local-ai-demo/`), on one small Azure server.
- **AI model:** Mistral, by API (free plan). The server itself is too small to run a model.
- **Who can open it:** only the team, through **Tailscale** (a private network). The server has no
  open ports on the internet.
- **Cost:** meant to stay at €0. Azure's free B2ats v2 server (750 hours a month), Tailscale's free
  plan (up to 6 users), Mistral's free plan. A €5 budget alert in Azure warns us if anything costs money.

## The one rule
**Only made-up or public information goes in.** Mistral's free plan may use what we type to train its
models. No client data, no names of leads, no passwords. The made-up documents in
`tools/local-ai-demo/documents/` are fine.

## Files
- `cloud-init.yaml`: paste it into Azure when creating the server. It installs Docker, Open WebUI
  (pinned to v0.14.3), Tailscale and 4 GB of swap, makes a random secret on the server, and publishes
  the app only inside Tailscale at `https://ivelro-ai.<your-tailnet>.ts.net`.
- The setup log on the server: `/var/log/team-ai-setup.log`. Run the setup again with
  `sudo bash /opt/team-ai/setup.sh`.

## Set it up (Antonis, about 45 minutes)

### 1. Azure account and the €5 alert
1. Go to azure.microsoft.com/free → **Try Azure for free** (or **Start free**).
2. Sign in with a Microsoft account for **admin@ivelro.com** (choose **Create one** if it has none).
3. Fill in phone and card. The card is only checked; the free plan doesn't charge it.
4. In the Azure portal, search **Budgets** → **+ Add**. Name `ivelro-5-euro`, amount **5**, monthly.
   Alerts: **80%** and **100%** of Actual, email **admin@ivelro.com** → **Create**.

### 2. Tailscale network and a one-time key
1. Go to login.tailscale.com and sign up (with your GitHub account `antwnakys` is simplest).
2. **DNS** page: make sure **MagicDNS** is on, then under **HTTPS Certificates** click **Enable HTTPS**.
3. **Settings → Keys → Generate auth key**. Reusable: off. Ephemeral: off. Expiration: 1 day.
   **Generate key** → copy it. Paste it only into Azure in step 3 (never into chat).

### 3. The server
1. Azure portal → **Virtual machines** → **Create** → **Azure virtual machine**.
2. **Basics**:
   - Subscription: the free one. Resource group: **Create new** → `ivelro-ai`.
   - Virtual machine name: `ivelro-ai`. Region: **(Europe) Germany West Central** (if the size below
     isn't offered there, try **West Europe** or **Sweden Central**).
   - Availability options: **No infrastructure redundancy required**.
   - Image: **Ubuntu Server 24.04 LTS - x64 Gen2**.
   - Size: **See all sizes** → **B2ats_v2** (it should say *Free services eligible*).
   - Authentication: **SSH public key**, username `azureuser`, **Generate new key pair**.
   - Public inbound ports: **None**.
3. **Disks**: OS disk type **Premium SSD**. Tick **Delete with VM**.
4. **Networking**: keep the new virtual network and the public IP (the server needs it to download
   updates). NIC network security group: **Basic**, public inbound ports **None**. Tick **Delete public
   IP and NIC when VM is deleted**.
5. **Advanced** → **Custom data**: open `cloud-init.yaml` on GitHub, copy all of it, paste it here,
   then replace `PASTE_TAILSCALE_AUTH_KEY_HERE` with the key from step 2.
6. **Review + create**: read the price shown. Tell Claude what it says before clicking **Create**.
7. **Create** → **Download private key and create resource**. Keep the `.pem` file on your Mac (only
   needed in an emergency; normally Tailscale is the way in).
8. Wait about 10 minutes. In Tailscale's **Machines** page, `ivelro-ai` appears.

### 4. First login and Mistral
1. Install Tailscale on your computer (tailscale.com/download) and log in with the same account.
2. Open `https://ivelro-ai.<your-tailnet>.ts.net` (Tailscale's Machines page shows the full name).
   Create the first account with **admin@ivelro.com**: the first account becomes the admin.
3. Mistral: console.mistral.ai → sign up with **admin@ivelro.com** → choose the free plan, verify the
   phone → **API Keys** → **Create new key** → copy it.
4. In Open WebUI: **Admin Panel → Settings → Connections** → the `https://api.mistral.ai/v1` connection
   → paste the key → **Save**.
5. **Admin Panel → Settings → Documents** → Embedding: engine **OpenAI**, URL `https://api.mistral.ai/v1`,
   paste the same key, model `mistral-embed` → **Save**.
6. Set up the demo assistants exactly as in `tools/local-ai-demo/README.md` step 4, but choose a Mistral
   model (for example `mistral-small-latest`) as the base model.

### 5. The team
1. Tailscale admin → **Users** → **Invite users** → send each person their link.
2. Each person installs Tailscale, accepts the invite, opens the address and signs up with their
   @ivelro.com email.
3. Admin Panel → **Users** → change each new person from *pending* to **user**.

## Later (optional)
- **Qwen**: an OpenRouter account with €5 prepaid and auto top-up off, then a second connection in
  Admin Panel → Settings → Connections with URL `https://openrouter.ai/api/v1`.
- **Update Open WebUI**: change the version in `/opt/team-ai/compose.yaml`, then
  `cd /opt/team-ai && sudo docker compose pull && sudo docker compose up -d`.
- **Log in to the server**: from a computer on Tailscale, `ssh azureuser@ivelro-ai`.
- **Stop paying for anything**: delete the resource group `ivelro-ai` in Azure (deletes everything).
