import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 2, title: 'SSH', icon: '🔑', blurb: 'Control a remote server securely, with keys instead of passwords.',
  lessons: [
    { id: '2.1', title: 'What SSH is, and how keys work', level: 'Beginner', time: 15, diagram: 'keys',
      objectives: ['Describe the client and server roles in SSH', 'Explain public and private keys', 'Say why a private key is never shared'],
      sections: [
        { h: 'SSH in plain words', html: h`<p><strong>SSH (Secure Shell)</strong> lets you run commands on another computer over an encrypted connection. Your computer runs the <strong>client</strong> (<code>ssh</code>). The server runs <strong>sshd</strong>, a service listening on <strong>TCP port 22</strong> by default. OpenSSH is the common implementation, and it is included in Windows 10/11 as an optional feature, so <code>ssh</code> works in PowerShell too.</p><div class="callout warn"><strong>Authorisation first.</strong> Only connect to servers you own or have written permission to administer. Trying passwords or keys on someone else's server is illegal in many places. In this course you practise on a simulated server only.</div>` },
        { h: 'Passwords versus keys', html: h`<p>A password can be guessed, reused or phished. Bots try thousands of passwords per hour against every public server. <strong>Key authentication</strong> uses a key pair created by <code>ssh-keygen</code>:</p><ul><li>The <strong>private key</strong> stays on your computer, ideally protected by a passphrase. It <em>is</em> your identity.</li><li>The <strong>public key</strong> (the <code>.pub</code> file) is placed on the server in <code>~/.ssh/authorized_keys</code>. It can be shown to anyone.</li></ul><p>When you connect, the server challenges you; only the holder of the private key can answer correctly. The private key itself is never sent.</p><div class="callout danger"><strong>Never share a private key or a password</strong>: not by chat, not in a Git repository, not in a support ticket, not with an AI assistant. Anyone who has it can act as you. If one leaks, remove the matching public key from every server and create a new pair. Share only the <code>.pub</code> file.</div>` },
        { h: 'Creating a key (Linux and Windows)', html: h`<pre data-lang="bash"># Linux / macOS / WSL
ssh-keygen -t ed25519 -C "you@laptop"
cat ~/.ssh/id_ed25519.pub</pre><pre data-lang="powershell"># Windows PowerShell (OpenSSH client installed)
ssh-keygen -t ed25519 -C "you@laptop"
Get-Content $env:USERPROFILE\.ssh\id_ed25519.pub</pre>`, adv: h`<p>ed25519 is a modern, compact key type. RSA keys still work (use at least 3072 bits). An <code>ssh-agent</code> can hold your unlocked key in memory so you type the passphrase once per session.</p>` },
      ],
      terms: [['Client', 'The ssh program you run.'], ['sshd', 'The SSH server daemon.'], ['Private key', 'Secret half of the key pair.'], ['Public key', 'Shareable half, goes in authorized_keys.'], ['Passphrase', 'Password that encrypts the private key file.']],
      mistakes: ['Posting a private key (id_ed25519) instead of the .pub file.', 'Sharing one key between many people.', 'Leaving key files readable by others.'],
      quiz: [{ q: 'Which file do you put on the server?', o: ['id_ed25519', 'id_ed25519.pub', 'known_hosts', 'config'], a: 1, why: 'The .pub file is the public key.' }, { q: 'Your private key appears in a public Git repo. First action?', o: ['Delete the commit and relax', 'Remove the matching public key from servers and make a new pair', 'Change your Wi-Fi password', 'Nothing, it is encrypted'], a: 1, why: 'Assume it is compromised, even if the commit is deleted: copies may exist.' }, { q: 'Default SSH port?', o: ['21', '22', '80', '443'], a: 1, why: 'TCP 22.' }],
      summary: ['Client ssh talks to server sshd, default port 22.', 'Key pair: private stays secret, public goes to the server.', 'Never share private keys or passwords; only connect where authorised.'],
      refs: refs('sshManual', 'sshKeygen', 'msOpenssh', 'msSshKeys'), lab: 'sshkeys' },
    { id: '2.2', title: 'Connecting safely: fingerprints, known_hosts, deploy users', level: 'Beginner', time: 15, diagram: 'ssh',
      objectives: ['Verify a host fingerprint on first connection', 'Understand known_hosts and host-key warnings', 'Use a dedicated deployment account instead of root'],
      sections: [
        { h: 'The fingerprint question', html: h`<pre data-lang="bash">$ ssh deploy@203.0.113.10
The authenticity of host '203.0.113.10' can't be established.
ED25519 key fingerprint is SHA256:...
Are you sure you want to continue connecting (yes/no/[fingerprint])?</pre><p>The server proves who it is with a <strong>host key</strong>. The first time, your client has nothing to compare against. Compare the fingerprint with the one in your hosting provider's console (or ask the server owner) <em>before</em> typing <code>yes</code>. This blocks a man-in-the-middle who answers instead of the real server. After <code>yes</code>, the key is stored in <code>~/.ssh/known_hosts</code>.</p><p>Later, if the key differs you get <strong>WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED</strong>. It may be a rebuilt server or an attack. Investigate before removing the old line.</p>` },
        { h: 'Use a dedicated deployment account', html: h`<p>Do not log in as <code>root</code>. Create a normal user for deployments, give it your public key, and (if it needs administration) put it in the <code>sudo</code> group. A leaked key then does not hand over the whole machine immediately.</p><pre data-lang="bash">sudo adduser deploy
sudo usermod -aG sudo deploy
ssh-copy-id deploy@203.0.113.10   # from your laptop</pre><p>Once keys work, administrators often set <code>PasswordAuthentication no</code> and <code>PermitRootLogin no</code> in <code>/etc/ssh/sshd_config</code>, then reload sshd. Test a <em>second</em> login in a new window before closing your first one, so a mistake cannot lock you out.</p>` },
        { h: 'Safe disconnection', html: h`<p>Type <code>exit</code> or press Ctrl+D. If a session freezes, press <kbd>Enter</kbd> then <code>~.</code> to close it. Long jobs should run inside <code>tmux</code> or as services so they survive a dropped connection.</p>` },
      ],
      terms: [['Fingerprint', 'Short hash identifying a key.'], ['known_hosts', 'File of host keys you accepted.'], ['Man-in-the-middle', 'Attacker relaying your traffic.'], ['Deploy user', 'Unprivileged account dedicated to deployments.']],
      mistakes: ['Typing yes without comparing the fingerprint.', 'Deleting known_hosts lines to silence a warning.', 'Disabling password login before testing key login.'],
      quiz: [{ q: 'When do you verify the fingerprint?', o: ['After logging in', 'On first connection, before answering yes', 'Never', 'Only for root'], a: 1, why: 'The first connection is the only moment an impostor can slip in unnoticed.' }, { q: 'The host key changed warning appears. Best response?', o: ['Delete known_hosts', 'Investigate why (rebuild? attack?) before trusting', 'Use -o StrictHostKeyChecking=no', 'Reinstall ssh'], a: 1, why: 'A change is exactly what an attack looks like.' }, { q: 'Why create a deploy user?', o: ['Faster ssh', 'Limits damage if its key leaks', 'Needed for Docker', 'Required by Ubuntu'], a: 1, why: 'Least privilege.' }],
      summary: ['Verify the fingerprint once, out-of-band.', 'known_hosts remembers servers; changes deserve investigation.', 'Use a dedicated non-root account with your public key.'],
      refs: refs('ssh', 'sshdConfig', 'ubuntuServer'), lab: 'sshkeys' },
    { id: '2.3', title: 'File transfer, ssh config and common errors', level: 'Intermediate', time: 18,
      objectives: ['Copy files with scp (and know sftp)', 'Write a ~/.ssh/config alias', 'Diagnose the common SSH errors'],
      sections: [
        { h: 'Copying files', html: h`<pre data-lang="bash">scp notes.txt deploy@203.0.113.10:~/        # upload
scp deploy@203.0.113.10:~/app.log .         # download
scp -r site/ deploy@203.0.113.10:/srv/      # a folder
sftp deploy@203.0.113.10                    # interactive: put, get, ls, cd</pre><p>Both use the SSH connection and its authentication. For large or repeated syncs, tools like <code>rsync</code> (over SSH) are better; for code, prefer <code>git clone/pull</code> on the server.</p>` },
        { h: 'Config file aliases', html: h`<pre data-lang="bash"># ~/.ssh/config
Host vps
    HostName 203.0.113.10
    User deploy
    Port 22
    IdentityFile ~/.ssh/id_ed25519</pre><p>Now <code>ssh vps</code> and <code>scp file vps:~/</code> work. Keep the file at mode 600. Run a single remote command with <code>ssh vps 'docker ps'</code>.</p>` },
        { h: 'Reading common errors', html: h`<table><tr><th>Message</th><th>Usual meaning</th><th>Check</th></tr><tr><td><code>Connection refused</code></td><td>Reached the machine, nothing listens on that port</td><td>Port number, is sshd running?</td></tr><tr><td><code>Connection timed out</code></td><td>Packets dropped</td><td>Firewall, wrong IP, server down</td></tr><tr><td><code>Could not resolve hostname</code></td><td>DNS/typo</td><td>Spelling, DNS record</td></tr><tr><td><code>Permission denied (publickey)</code></td><td>No accepted key</td><td>Right key? <code>-i</code>; key in authorized_keys; permissions</td></tr><tr><td><code>UNPROTECTED PRIVATE KEY FILE</code></td><td>Key readable by others</td><td><code>chmod 600</code> the key</td></tr><tr><td><code>REMOTE HOST IDENTIFICATION HAS CHANGED</code></td><td>Host key differs</td><td>Investigate</td></tr></table><p><code>ssh -v</code> prints verbose diagnostics. The troubleshooting module has hands-on practice for each.</p>`, adv: h`<p>On the server, wrong permissions on <code>~</code>, <code>~/.ssh</code> or <code>authorized_keys</code> make sshd ignore your key (StrictModes). Logs are in <code>/var/log/auth.log</code> or <code>journalctl -u ssh</code>.</p>` },
      ],
      terms: [['scp', 'Secure copy over SSH.'], ['sftp', 'Interactive file transfer over SSH.'], ['Host alias', 'Short name defined in ~/.ssh/config.']],
      mistakes: ['Uploading secrets with scp then leaving them in /tmp.', 'Wrong case: -P (scp) vs -p (ssh) for the port.', 'Editing sshd_config remotely without a second session open.'],
      quiz: [{ q: 'Port option for scp?', o: ['-p', '-P', '-port', '-o'], a: 1, why: 'scp uses capital -P; ssh uses lowercase -p.' }, { q: '"Connection refused" most likely means...', o: ['Wrong password', 'Nothing is listening on that port', 'Key too short', 'DNS failed'], a: 1, why: 'The host answered, but no service accepted the connection.' }, { q: 'Which line defines the key used for an alias?', o: ['HostName', 'User', 'IdentityFile', 'Port'], a: 2, why: 'IdentityFile points to the private key.' }],
      summary: ['scp/sftp reuse your SSH login.', 'config aliases save typing and mistakes.', 'Read errors literally: refused vs timeout vs denied.'],
      refs: refs('scp', 'sftp', 'sshConfig', 'ssh'), lab: 'sshconfig' },
  ],
};
