// Practice laboratories: each goal is validated against simulated state (not just typed text).
const ok = (s, re) => s.log.some(l => l.code === 0 && re.test(l.cmd));
const any = (s, re) => s.log.some(l => re.test(l.cmd));
const L = s => s.world.local, V = s => s.world.vps;
const ct = (m, n) => m.docker.containers.find(c => c.name === n);
const running = (m, n) => { const c = ct(m, n); return !!c && c.status === 'running'; };
const H = '/home/student';
const vol = (m, n) => m.docker.volumes[n];
const wget = (s, host, re) => s.log.some(l => l.code === 0 && l.host === host && re.test(l.cmd));
const hasKey = s => { const n = L(s).get(H + '/.ssh/id_ed25519'); return !!n && n.m === 0o600; };
const g = (t, c, h, sol) => ({ t, c, h, sol });

export const LABS = [
  { id: 'nav', module: 1, title: 'Find your way around', env: 'std', blurb: 'pwd, ls, cd, cat and hidden files.', goals: [
    g('Print your current directory with pwd', s => ok(s, /^pwd/), ['The command name is short: print working directory.'], 'pwd'),
    g('List files in long format (ls -l)', s => ok(s, /^ls\s+(-\w*l|.*\s-\w*l)/), ['ls takes options. -l means "long listing".'], 'ls -l'),
    g('Move into ~/projects/demo', s => s.visited.has('local:' + H + '/projects/demo'), ['cd changes directory. ~ means your home directory.'], 'cd ~/projects/demo'),
    g('Read README.md with cat', s => ok(s, /^cat\s+.*README\.md/), ['cat prints a file. Use ls first if you are unsure of the name.'], 'cat README.md'),
    g('Show hidden files (names starting with a dot)', s => ok(s, /^ls\s+.*-\w*a/), ['Add the option that means "all".'], 'ls -a'),
    g('Go back to your home directory', s => L(s).cwd === H && s.visited.has('local:' + H + '/projects/demo'), ['cd with no argument goes home.'], 'cd'),
  ] },
  { id: 'files', module: 1, title: 'Create, copy, move, delete', env: 'std', blurb: 'mkdir, echo >, cp, mv, rm.', goals: [
    g('Create the nested folders site/css in one command', s => !!L(s).get(H + '/site/css'), ['mkdir needs -p to create parents.'], 'mkdir -p site/css'),
    g('Create site/index.html containing a <h1> line (use echo and >)', s => { const n = L(s).get(H + '/site/index.html'); return !!n && /<h1>/.test(n.s); }, ['echo "text" > file writes text into a file.', "Quote the text: echo '<h1>Hello</h1>' > site/index.html"], "echo '<h1>Hello</h1>' > site/index.html"),
    g('Copy it to site/index.bak.html', s => !!L(s).get(H + '/site/index.bak.html'), ['cp SOURCE DEST'], 'cp site/index.html site/index.bak.html'),
    g('Rename the copy to site/backup.html with mv', s => !!L(s).get(H + '/site/backup.html') && !L(s).get(H + '/site/index.bak.html'), ['mv both moves and renames.'], 'mv site/index.bak.html site/backup.html'),
    g('Delete site/backup.html with rm', s => !L(s).get(H + '/site/backup.html') && !!L(s).get(H + '/site/index.html') && any(s, /^rm\b/), ['rm removes files immediately. There is NO recycle bin on the command line.'], 'rm site/backup.html'),
  ] },
  { id: 'perms', module: 1, title: 'Permissions and secrets', env: 'std', blurb: 'chmod, executable scripts, protecting a secrets file.', goals: [
    g('Look at permissions with ls -l', s => ok(s, /^ls\s+.*-\w*l/), ['ls -l shows -rw-r--r-- style permissions.'], 'ls -l'),
    g('Try ./deploy.sh and see it fail (it is not executable yet)', s => s.log.some(l => /^\.\/deploy\.sh/.test(l.cmd) && l.code !== 0), ['Run it with ./ in front of the name.'], './deploy.sh'),
    g('Make deploy.sh executable', s => (L(s).get(H + '/deploy.sh').m & 0o100) > 0, ['chmod +x FILE adds the execute permission.'], 'chmod +x deploy.sh'),
    g('Run ./deploy.sh successfully', s => ok(s, /^\.\/deploy\.sh/), ['Run it again now.'], './deploy.sh'),
    g('Protect secrets/app.env: only you may read/write it (600)', s => L(s).get(H + '/secrets/app.env').m === 0o600, ['6 = read+write for the owner, 0 for group and others.'], 'chmod 600 secrets/app.env'),
    g('Make the secrets folder private to you (700)', s => L(s).get(H + '/secrets').m === 0o700, ['7 = read+write+execute. Directories need x to be entered.'], 'chmod 700 secrets'),
  ] },
  { id: 'system', module: 1, title: 'Processes, services and packages', env: 'std', start: 'vps', blurb: 'ps, systemctl, df, apt on the practice server.', goals: [
    g('Check who you are with whoami', s => ok(s, /^whoami/), ['One word.'], 'whoami'),
    g('Show running processes with ps aux', s => ok(s, /^ps\s+aux/), ['ps aux lists every process.'], 'ps aux'),
    g('Check the ssh service with systemctl status', s => ok(s, /^systemctl\s+status\s+ssh/), ['systemctl status SERVICE'], 'systemctl status ssh'),
    g('Check free disk space in human units', s => ok(s, /^df\s+-\w*h/), ['df -h'], 'df -h'),
    g('Refresh the package lists as root (sudo apt update)', s => ok(s, /^sudo\s+apt(-get)?\s+update/), ['Package changes need root privileges: prefix with sudo.'], 'sudo apt update'),
    g('Install htop and tree', s => V(s).pkgs.has('htop') && V(s).pkgs.has('tree'), ['sudo apt install -y htop tree'], 'sudo apt install -y htop tree'),
  ] },
  { id: 'sshkeys', module: 2, title: 'Your first SSH key and login', env: 'std', blurb: 'ssh-keygen, ssh-copy-id, fingerprint check, login, logout.', goals: [
    g('Generate an ed25519 key pair', s => hasKey(s), ['ssh-keygen -t ed25519', 'Press Enter to accept the default path. The passphrase prompt is masked; in this simulation anything is fine.'], 'ssh-keygen -t ed25519'),
    g('Read the PUBLIC key (the .pub file)', s => ok(s, /^cat\s+.*id_ed25519\.pub/), ['The public key ends in .pub and is safe to share.'], 'cat ~/.ssh/id_ed25519.pub'),
    g('Install your public key on the server (user deploy @ 203.0.113.10)', s => { const a = V(s).get('/home/deploy/.ssh/authorized_keys'); const p = L(s).get(H + '/.ssh/id_ed25519.pub'); return !!a && !!p && a.s.includes(p.s.split(' ')[1]); }, ['ssh-copy-id user@host', 'Check the fingerprint prompt, then type yes. This simulation skips the password step.'], 'ssh-copy-id deploy@203.0.113.10'),
    g('Log in using the key (no password)', s => s.authLog.some(a => a.how === 'key'), ['ssh user@host. The key is found automatically in ~/.ssh.'], 'ssh deploy@203.0.113.10'),
    g('Run hostname on the server', s => wget(s, 'vps', /^hostname/), ['You are on the server when the prompt shows deploy@deploy-vps.'], 'hostname'),
    g('Log out safely with exit', s => s.stack.length === 1 && s.authLog.length > 0, ['exit (or Ctrl+D) closes the SSH session.'], 'exit'),
  ] },
  { id: 'sshconfig', module: 2, title: 'SSH config and file transfer', env: 'lab', blurb: 'Shortcut alias in ~/.ssh/config, scp, one-shot remote commands.', goals: [
    g('Create ~/.ssh/config with a "Host vps" entry (HostName, User, IdentityFile)', s => { const n = L(s).get(H + '/.ssh/config'); return !!n && /Host\s+vps/.test(n.s) && /HostName\s+203\.0\.113\.10/.test(n.s) && /User\s+deploy/.test(n.s) && /IdentityFile/.test(n.s); }, ['Use nano ~/.ssh/config and the editor that opens.', 'Lines: Host vps / HostName 203.0.113.10 / User deploy / IdentityFile ~/.ssh/id_ed25519 (indent the options).'], 'nano ~/.ssh/config\n(Host vps\\n    HostName 203.0.113.10\\n    User deploy\\n    IdentityFile ~/.ssh/id_ed25519)'),
    g('Connect with the short alias: ssh vps', s => ok(s, /^ssh\s+vps\s*$/) || s.authLog.length > 0 && any(s, /^ssh\s+vps/), ['Accept the fingerprint prompt once (type yes).'], 'ssh vps'),
    g('Back on your laptop, create notes.txt', s => !!L(s).get(H + '/notes.txt'), ['echo hello > notes.txt (run exit first if you are on the server).'], 'exit\necho "deploy notes" > notes.txt'),
    g('Copy it to the server with scp', s => !!V(s).get('/home/deploy/notes.txt'), ['scp FILE alias:path', 'scp notes.txt vps:~/'], 'scp notes.txt vps:~/'),
    g('Run one command remotely without opening a shell', s => any(s, /^ssh\s+vps\s+['"]?ls/) , ["ssh vps 'ls'"], "ssh vps 'ls'"),
  ] },
  { id: 'dockerbasics', module: 4, title: 'Run your first containers', env: 'std', blurb: 'docker run, ps, logs, stop, rm.', goals: [
    g('Run the hello-world image', s => ok(s, /^docker\s+run\s+(--rm\s+)?hello-world/), ['docker run IMAGE'], 'docker run hello-world'),
    g('Start nginx in the background on host port 8080 named web', s => running(L(s), 'web') && ct(L(s), 'web').ports.some(p => p.host === 8080), ['-d detaches, --name names it, -p HOST:CONTAINER publishes a port.'], 'docker run -d --name web -p 8080:80 nginx:alpine'),
    g('List running containers', s => ok(s, /^docker\s+ps/), ['docker ps'], 'docker ps'),
    g('Fetch the page with curl', s => ok(s, /^curl\s+.*8080/), ['curl http://localhost:8080'], 'curl http://localhost:8080'),
    g('Read the container logs', s => ok(s, /^docker\s+logs\s+web/), ['docker logs NAME'], 'docker logs web'),
    g('Stop and remove the container', s => !ct(L(s), 'web') && any(s, /^docker\s+stop/), ['docker stop web, then docker rm web'], 'docker stop web\ndocker rm web'),
  ] },
  { id: 'build', module: 5, title: 'Build and run the Flask image', env: 'std', blurb: 'docker build, a crashing container, logs, environment variables.', goals: [
    g('Enter the project folder', s => s.visited.has('local:' + H + '/flask-demo'), ['cd flask-demo'], 'cd flask-demo'),
    g('Build the image flask-demo:1.0', s => L(s).docker.images.some(i => i.ref === 'flask-demo:1.0'), ['docker build -t NAME:TAG . (the dot is the build context)'], 'docker build -t flask-demo:1.0 .'),
    g('Run it WITHOUT a secret and watch it fail', s => ct(L(s), 'web') && ct(L(s), 'web').status !== 'running' || ok(s, /^docker\s+logs/), ['docker run -d --name web -p 8000:8000 flask-demo:1.0'], 'docker run -d --name web -p 8000:8000 flask-demo:1.0'),
    g('Find the reason in the logs', s => ok(s, /^docker\s+logs\s+web/), ['docker logs web. Read the last line of the error.'], 'docker logs web'),
    g('Remove it and run again with -e SECRET_KEY=... so it stays running', s => running(L(s), 'web') && !!ct(L(s), 'web').env.SECRET_KEY, ['docker rm web first. Then add -e SECRET_KEY=practice-secret', 'Real secrets belong in an env file, not in shell history.'], 'docker rm web\ndocker run -d --name web -p 8000:8000 -e SECRET_KEY=practice-secret flask-demo:1.0'),
    g('Check /health with curl', s => ok(s, /^curl\s+.*8000\/health/), ['curl http://localhost:8000/health'], 'curl http://localhost:8000/health'),
  ] },
  { id: 'volumes', module: 7, title: 'Data that survives', env: 'volumes', blurb: 'See data vanish, then keep it with a named volume, and back it up.', goals: [
    g('Run web (no volume) and hit it twice with curl', s => any(s, /docker\s+run.*-p\s*8000:8000/) && s.log.filter(l => l.code === 0 && /^curl\s+.*localhost:8000\/?\s*$/.test(l.cmd)).length >= 2, ['docker run -d --name web -p 8000:8000 -e SECRET_KEY=x flask-demo:1.0', 'Then: curl localhost:8000 (twice). Watch "visits".'], 'docker run -d --name web -p 8000:8000 -e SECRET_KEY=x flask-demo:1.0\ncurl localhost:8000\ncurl localhost:8000'),
    g('Delete the container (docker rm -f web) and see the counter restart at 1', s => !ct(L(s), 'web') && any(s, /docker\s+rm\s+.*web/), ['Run it again afterwards and curl once. The counter starts over: data lived in the container layer.'], 'docker rm -f web'),
    g('Create a named volume appdata', s => !!vol(L(s), 'appdata'), ['docker volume create appdata'], 'docker volume create appdata'),
    g('Run web with -v appdata:/data and generate 3 visits', s => { const v = vol(L(s), 'appdata'); return !!v && (v.data.hits || 0) >= 3; }, ['-v appdata:/data mounts the volume where the app stores app.db', 'curl localhost:8000 three times'], 'docker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v appdata:/data flask-demo:1.0\ncurl localhost:8000 (x3)'),
    g('Delete the container, start a new one on the same volume: the counter continues', s => { const v = vol(L(s), 'appdata'); return !!v && (v.data.hits || 0) >= 4 && s.log.filter(l => /docker\s+run.*appdata:\/data/.test(l.cmd) && l.code === 0).length >= 2; }, ['docker rm -f web, run the same command again, curl once: visits should be 4 or more.'], 'docker rm -f web\ndocker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v appdata:/data flask-demo:1.0\ncurl localhost:8000'),
    g('Back the volume up to ~/appdata.tgz using a throwaway alpine container', s => { const f = L(s).get(H + '/appdata.tgz'); return !!f && !!f.meta; }, ['Mount the volume AND your current folder, then tar.', 'cd ~ first so "$PWD" is your home.'], 'cd ~\ndocker run --rm -v appdata:/data -v "$PWD":/backup alpine tar czf /backup/appdata.tgz -C /data .'),
  ] },
  { id: 'compose', module: 6, title: 'Compose the Flask stack', env: 'compose', blurb: 'compose up/down/ps/logs, .env files, and volumes that survive down.', goals: [
    g('Enter flask-demo and try docker compose up -d (it should fail: no .env)', s => s.visited.has('local:' + H + '/flask-demo') && s.log.some(l => /compose\s+up/.test(l.cmd) && l.code !== 0), ['cd flask-demo, then docker compose up -d'], 'cd flask-demo\ndocker compose up -d'),
    g('Create .env from the example', s => !!L(s).get(H + '/flask-demo/.env'), ['cp .env.example .env'], 'cp .env.example .env'),
    g('Start the stack', s => running(L(s), 'flask-demo-web-1'), ['docker compose up -d --build'], 'docker compose up -d'),
    g('Inspect with docker compose ps and logs', s => ok(s, /compose\s+ps/) && ok(s, /compose\s+logs/), ['Both subcommands.'], 'docker compose ps\ndocker compose logs'),
    g('Call the app twice (curl localhost:8000)', s => { const v = vol(L(s), 'flask-demo_appdata'); return !!v && (v.data.hits || 0) >= 2; }, ['curl localhost:8000'], 'curl localhost:8000\ncurl localhost:8000'),
    g('Run docker compose down: containers go, the volume stays', s => !ct(L(s), 'flask-demo-web-1') && !!vol(L(s), 'flask-demo_appdata') && any(s, /compose\s+down/), ['Do NOT add -v: that deletes the data.'], 'docker compose down'),
    g('Start it again: visits continue (data survived)', s => running(L(s), 'flask-demo-web-1') && s.log.some(l => /compose\s+down/.test(l.cmd)) && (vol(L(s), 'flask-demo_appdata').data.hits || 0) >= 3, ['docker compose up -d, then curl localhost:8000'], 'docker compose up -d\ncurl localhost:8000'),
  ] },
  { id: 'deploy', module: 9, title: 'Deploy the Flask app to the VPS', env: 'deploy', blurb: 'The full workflow: firewall, clone, env file, compose, HTTPS check.', goals: [
    g('Connect to the server: ssh vps', s => s.authLog.some(a => a.how === 'key'), ['The alias vps is already in your SSH config.'], 'ssh vps'),
    g('Before deploying, see what the public site says (expect 502)', s => any(s, /^curl\s+.*app\.example\.com/), ['curl -I https://app.example.com', 'A 502 means nginx works but nothing answers behind it yet.'], 'curl -I https://app.example.com'),
    g('Clone the code on the server', s => !!V(s).get('/home/deploy/flask-demo/compose.yaml'), ['git clone ' + 'https://git.example.com/demo/flask-demo.git'], 'git clone https://git.example.com/demo/flask-demo.git'),
    g('Create .env with your own SECRET_KEY (not the example value)', s => { const n = V(s).get('/home/deploy/flask-demo/.env'); return !!n && /SECRET_KEY=\S{12,}/.test(n.s) && !/change-me/.test(n.s); }, ['Generate a long random value. In this practice: echo "SECRET_KEY=some-long-random-string" > .env', 'Never commit .env.'], 'cd flask-demo\necho "SECRET_KEY=Zk3m8x1Qp0wVt7Lr" > .env'),
    g('Build and start the stack', s => running(V(s), 'flask-demo-web-1'), ['docker compose up -d --build'], 'docker compose up -d --build'),
    g('Health check on the server (localhost:8000/health)', s => wget(s, 'vps', /^curl\s+.*localhost:8000\/health/), ['curl localhost:8000/health'], 'curl localhost:8000/health'),
    g('Open the firewall ONLY for SSH, 80 and 443, then enable it (SSH first!)', s => { const u = V(s).ufw; return u.active && ['22/tcp', 'OpenSSH'].some(r => u.rules.includes(r)) && u.rules.includes('80/tcp') && u.rules.includes('443/tcp'); }, ['sudo ufw allow OpenSSH, then 80/tcp and 443/tcp, then sudo ufw enable.'], 'sudo ufw allow OpenSSH\nsudo ufw allow 80/tcp\nsudo ufw allow 443/tcp\nsudo ufw enable'),
    g('Verify the public HTTPS endpoint returns the app (curl https://app.example.com/health)', s => s.log.some(l => l.code === 0 && /^curl\s+.*https:\/\/app\.example\.com\/health/.test(l.cmd)), ['Use the full https:// URL'], 'curl https://app.example.com/health'),
  ] },
  { id: 'final', module: 12, title: 'Final project: deploy, update, back up, recover', env: 'final', blurb: 'The assessment lab. Fewer hints: you decide the commands.', final: true, goals: [
    g('Create an SSH key pair on the laptop', s => hasKey(s), ['ssh-keygen -t ed25519'], 'ssh-keygen -t ed25519'),
    g('Authorise the key on the server (deploy@203.0.113.10)', s => { const a = V(s).get('/home/deploy/.ssh/authorized_keys'); const p = L(s).get(H + '/.ssh/id_ed25519.pub'); return !!a && !!p && a.s.includes(p.s.split(' ')[1]); }, ['ssh-copy-id'], 'ssh-copy-id deploy@203.0.113.10'),
    g('Log in with the key', s => s.authLog.some(a => a.how === 'key'), ['ssh deploy@203.0.113.10'], 'ssh deploy@203.0.113.10'),
    g('Firewall: allow SSH, 80, 443 and enable (in a safe order)', s => { const u = V(s).ufw; return u.active && ['22/tcp', 'OpenSSH'].some(r => u.rules.includes(r)) && u.rules.includes('80/tcp') && u.rules.includes('443/tcp'); }, ['Allow SSH before enabling, or you lock yourself out.'], 'sudo ufw allow OpenSSH\nsudo ufw allow 80/tcp\nsudo ufw allow 443/tcp\nsudo ufw enable'),
    g('Get the code onto the server', s => !!V(s).get('/home/deploy/flask-demo/compose.yaml'), ['git clone ' + 'https://git.example.com/demo/flask-demo.git'], 'git clone https://git.example.com/demo/flask-demo.git'),
    g('Create a private .env with a real-looking SECRET_KEY', s => { const n = V(s).get('/home/deploy/flask-demo/.env'); return !!n && /SECRET_KEY=\S{12,}/.test(n.s) && !/change-me/.test(n.s); }, ['echo "SECRET_KEY=..." > .env'], 'echo "SECRET_KEY=Zk3m8x1Qp0wVt7Lr" > .env'),
    g('Start the stack with Compose', s => running(V(s), 'flask-demo-web-1'), ['docker compose up -d --build (inside the project folder)'], 'docker compose up -d --build'),
    g('Verify health through the public HTTPS name', s => s.log.some(l => l.code === 0 && /curl\s+.*https:\/\/app\.example\.com/.test(l.cmd)), ['curl https://app.example.com/health'], 'curl https://app.example.com/health'),
    g('Generate at least 3 visits so there is data worth protecting', s => { const v = vol(V(s), 'flask-demo_appdata'); return !!v && (v.data.hits || 0) >= 3; }, ['curl localhost:8000 three times'], 'curl localhost:8000 (x3)'),
    g('Back the volume up to a .tgz file on the server', s => { let found = false; const walk = n => { if (n.t === 'f') { if (/\.tgz$/.test('') ) found = true; if (n.meta && n.meta.vol) found = true; } else Object.values(n.c).forEach(walk); }; walk(V(s).fs); return found; }, ['docker run --rm -v VOLUME:/data -v "$PWD":/backup alpine tar czf /backup/NAME.tgz -C /data .', 'Volume name: docker volume ls'], 'docker run --rm -v flask-demo_appdata:/data -v "$PWD":/backup alpine tar czf /backup/backup.tgz -C /data .'),
    g('Update to the new release (git pull + rebuild) and prove version 2.0 is live', s => { const c = ct(V(s), 'flask-demo-web-1'); return !!c && c.status === 'running' && c.version === '2.0'; }, ['git pull, then docker compose up -d --build'], 'git pull\ndocker compose up -d --build'),
    g('Data survived the update (visits still counted)', s => { const v = vol(V(s), 'flask-demo_appdata'); return !!v && (v.data.hits || 0) >= 3 && ct(V(s), 'flask-demo-web-1') && ct(V(s), 'flask-demo-web-1').version === '2.0'; }, ['Check with curl localhost:8000 and read "visits".'], 'curl localhost:8000'),
    g('Disaster drill: delete the volume with compose down -v, then RESTORE it from your backup', s => V(s).docker.volDeleted && !!vol(V(s), 'flask-demo_appdata') && (vol(V(s), 'flask-demo_appdata').data.hits || 0) >= 3, ['After down -v, run tar xzf from the backup into a volume with the SAME name, then compose up -d.'], 'docker compose down -v\ndocker run --rm -v flask-demo_appdata:/data -v "$PWD":/backup alpine tar xzf /backup/backup.tgz -C /data\ndocker compose up -d'),
    g('The restored app is running and serving the recovered visit count', s => running(V(s), 'flask-demo-web-1') && any(s, /tar\s+xzf/), ['docker compose up -d then curl localhost:8000'], 'docker compose up -d\ncurl localhost:8000'),
  ] },
  // ---- troubleshooting ----
  { id: 't-ssh-refused', module: 11, title: 'SSH: Connection refused', env: 'ssh-refused', blurb: 'The server is up but ssh says refused.', scenario: 'You are told the server is running, but "ssh deploy@203.0.113.10" prints "Connection refused". Your key is already installed. Diagnose and connect.', goals: [
    g('Reproduce the error', s => s.log.some(l => /^ssh\s+.*203\.0\.113\.10/.test(l.cmd) && l.code !== 0), ['ssh deploy@203.0.113.10'], 'ssh deploy@203.0.113.10'),
    g('Connect successfully (the provider says sshd listens on port 2222)', s => s.authLog.some(a => a.how === 'key'), ['"Connection refused" on the default port can mean the service listens on another port. Use -p.'], 'ssh -p 2222 deploy@203.0.113.10'),
    g('Leave safely', s => s.stack.length === 1 && s.authLog.length > 0, ['exit'], 'exit'),
  ] },
  { id: 't-wrong-key', module: 11, title: 'SSH: Permission denied (publickey)', env: 'wrong-key', blurb: 'You have two keys; the server trusts only one.', scenario: 'Password login is disabled. You have two private keys in ~/.ssh: id_ed25519 and deploy_key. Only one is authorised on the server. Get in.', goals: [
    g('Reproduce: plain ssh is denied', s => s.log.some(l => /^ssh\s+/.test(l.cmd) && l.code !== 0), ['ssh deploy@203.0.113.10 (type yes at the fingerprint prompt if asked)'], 'ssh deploy@203.0.113.10'),
    g('Look at which keys exist', s => ok(s, /^ls\s+.*\.ssh/), ['ls ~/.ssh'], 'ls ~/.ssh'),
    g('Log in by choosing the right key explicitly', s => s.authLog.some(a => a.how === 'key'), ['ssh -i PATH user@host', 'Try the other key.'], 'ssh -i ~/.ssh/deploy_key deploy@203.0.113.10'),
  ] },
  { id: 't-key-perms', module: 11, title: 'SSH: key permissions too open', env: 'key-perms', blurb: 'UNPROTECTED PRIVATE KEY FILE warning.', scenario: 'The key is authorised, but ssh ignores it. Read the warning carefully.', goals: [
    g('Reproduce the warning', s => s.log.some(l => /^ssh\s+/.test(l.cmd) && l.code !== 0), ['ssh deploy@203.0.113.10'], 'ssh deploy@203.0.113.10'),
    g('Fix the private key permissions (600)', s => L(s).get(H + '/.ssh/id_ed25519').m === 0o600, ['chmod 600 ~/.ssh/id_ed25519'], 'chmod 600 ~/.ssh/id_ed25519'),
    g('Log in with the key', s => s.authLog.some(a => a.how === 'key'), ['ssh again'], 'ssh deploy@203.0.113.10'),
  ] },
  { id: 't-port-in-use', module: 11, title: 'Port already in use', env: 'port-in-use', blurb: 'docker run -p 80:80 fails.', scenario: 'You are on the VPS. You want the nginx container on port 80, but docker run fails.', goals: [
    g('Reproduce: docker run -d --name web -p 80:80 nginx:alpine', s => s.log.some(l => /docker\s+run.*-p\s*80:80/.test(l.cmd) && l.code !== 0), ['Read the error: something already uses port 80.'], 'docker run -d --name web -p 80:80 nginx:alpine'),
    g('Find what is listening on port 80', s => ok(s, /^(sudo\s+)?ss\s+-\w*l/), ['ss -tlnp lists listening sockets.'], 'ss -tlnp'),
    g('Stop the host nginx (sudo systemctl stop nginx)', s => !V(s).services.nginx.active, ['Only do this when you are sure nothing important needs it. Here it is safe.'], 'sudo systemctl stop nginx'),
    g('Remove the failed container and run it again so it is running on port 80', s => running(V(s), 'web') && ct(V(s), 'web').ports.some(p => p.host === 80), ['docker rm web first.'], 'docker rm web\ndocker run -d --name web -p 80:80 nginx:alpine'),
  ] },
  { id: 't-build-fail', module: 11, title: 'Docker build fails', env: 'build-fail', blurb: 'COPY cannot find a file.', scenario: 'docker build prints "not found". Fix the Dockerfile.', goals: [
    g('Enter ~/flask-demo and run the build to see the error', s => s.log.some(l => /docker\s+build/.test(l.cmd) && l.code !== 0), ['cd flask-demo; docker build -t flask-demo:1.0 .'], 'cd flask-demo\ndocker build -t flask-demo:1.0 .'),
    g('Compare the filename in the error with ls', s => ok(s, /^ls/), ['ls shows the real name: requirements.txt'], 'ls'),
    g('Fix the typo in the Dockerfile (use nano)', s => /COPY requirements\.txt/.test(L(s).get(H + '/flask-demo/Dockerfile').s), ['nano Dockerfile; correct "reqirements.txt"', 'Save in the editor.'], 'nano Dockerfile  (fix: COPY requirements.txt .)'),
    g('Build successfully', s => L(s).docker.images.some(i => i.ref === 'flask-demo:1.0'), ['Run the build again.'], 'docker build -t flask-demo:1.0 .'),
  ] },
  { id: 't-missing-dep', module: 11, title: 'Missing dependency', env: 'missing-dep', blurb: 'The image builds but the container will not start.', scenario: 'The build passes, but the container exits immediately. Find the missing package.', goals: [
    g('Build the image', s => L(s).docker.images.some(i => i.ref === 'flask-demo:1.0'), ['cd flask-demo; docker build -t flask-demo:1.0 .'], 'cd flask-demo\ndocker build -t flask-demo:1.0 .'),
    g('Run it and read the failure in docker logs', s => ok(s, /docker\s+logs/), ['docker run -d --name web -e SECRET_KEY=x -p 8000:8000 flask-demo:1.0, then docker logs web'], 'docker run -d --name web -e SECRET_KEY=x -p 8000:8000 flask-demo:1.0\ndocker logs web'),
    g('Add gunicorn to requirements.txt', s => /gunicorn/.test(L(s).get(H + '/flask-demo/requirements.txt').s), ['nano requirements.txt (add a line: gunicorn==22.0.0)'], 'nano requirements.txt'),
    g('Rebuild, remove the old container and run again so it stays up', s => running(L(s), 'web'), ['docker rm web; docker build ...; docker run ...'], 'docker rm web\ndocker build -t flask-demo:1.0 .\ndocker run -d --name web -e SECRET_KEY=x -p 8000:8000 flask-demo:1.0'),
  ] },
  { id: 't-restart-loop', module: 11, title: 'Container restarting forever', env: 'restart-loop', blurb: 'Status "Restarting" and a missing environment variable.', scenario: 'A container named web keeps restarting. Find out why and fix it correctly.', goals: [
    g('Look at the container list including status', s => ok(s, /^docker\s+ps/), ['docker ps -a'], 'docker ps -a'),
    g('Read the logs to find the cause', s => ok(s, /^docker\s+logs/), ['docker logs web'], 'docker logs web'),
    g('Recreate the container with the missing variable and keep it running', s => running(L(s), 'web') && !!ct(L(s), 'web').env.SECRET_KEY, ['docker rm -f web, then docker run again with -e SECRET_KEY=...'], 'docker rm -f web\ndocker run -d --name web -p 8000:8000 -e SECRET_KEY=practice --restart unless-stopped flask-demo:1.0'),
    g('Prove it works with curl', s => ok(s, /^curl\s+.*8000/), ['curl localhost:8000/health'], 'curl localhost:8000/health'),
  ] },
  { id: 't-persist', module: 11, title: 'Database will not open (bind-mount ownership)', env: 'persist-perms', blurb: 'Bind-mounted folder is owned by root.', scenario: 'The app runs as UID 10001 and stores its SQLite file in ./data (bind mount). Requests fail with HTTP 500.', goals: [
    g('Run the app with ./data mounted at /data', s => any(s, /docker\s+run.*-v\s+\S*data:\/data/) && ct(L(s), 'web'), ['cd flask-demo; docker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v "$PWD/data":/data flask-demo:1.0'], 'cd flask-demo\ndocker run -d --name web -p 8000:8000 -e SECRET_KEY=x -v "$PWD/data":/data flask-demo:1.0'),
    g('Reproduce the 500 error with curl and read the log', s => ok(s, /^curl\s+.*8000/) && ok(s, /docker\s+logs/), ['curl localhost:8000 ; docker logs web'], 'curl localhost:8000\ndocker logs web'),
    g('Check who owns the data folder (ls -l)', s => ok(s, /^ls\s+.*-\w*l/), ['ls -ld data  or  ls -l'], 'ls -l'),
    g('Give the app user (10001) ownership', s => L(s).get(H + '/flask-demo/data').o === '10001', ['sudo chown -R 10001:10001 data'], 'sudo chown -R 10001:10001 data'),
    g('curl again: visits is counted', s => { const n = L(s).get(H + '/flask-demo/data/app.db'); return !!n; }, ['curl localhost:8000'], 'curl localhost:8000'),
  ] },
  { id: 't-dns', module: 11, title: 'Domain points to the wrong server', env: 'dns', blurb: 'DNS A record is stale.', scenario: 'The domain app.example.com does not load, although the server is healthy.', goals: [
    g('Look up the record with dig', s => ok(s, /^dig/), ['dig +short app.example.com'], 'dig +short app.example.com'),
    g('Confirm the page fails', s => s.log.some(l => /^curl\s+.*app\.example\.com/.test(l.cmd) && l.code !== 0), ['curl -I https://app.example.com'], 'curl -I https://app.example.com'),
    g('Fix the A record to the real server 203.0.113.10 (registrar panel stand-in)', s => s.world.dns['app.example.com'] === '203.0.113.10', ['dns-panel set A app.example.com 203.0.113.10'], 'dns-panel set A app.example.com 203.0.113.10'),
    g('Verify: the name now resolves to the server', s => s.log.some(l => /^dig\s+.*app\.example\.com/.test(l.cmd)) && s.world.dns['app.example.com'] === '203.0.113.10' && any(s, /dns-panel/) && s.log.filter(l => /^dig/.test(l.cmd)).length >= 2, ['dig +short again'], 'dig +short app.example.com'),
  ] },
  { id: 't-502', module: 11, title: 'HTTP 502 Bad Gateway', env: 'bad-gateway', blurb: 'Reverse proxy cannot reach the app.', scenario: 'https://app.example.com returns 502. You are on the VPS.', goals: [
    g('Confirm the 502', s => s.log.some(l => /^curl\s+.*app\.example\.com/.test(l.cmd)), ['curl -I https://app.example.com'], 'curl -I https://app.example.com'),
    g('Check the container and its published port', s => ok(s, /^docker\s+ps/), ['docker ps: look at the PORTS column'], 'docker ps'),
    g('Fix the nginx proxy_pass to the real port (nano /etc/nginx/sites-enabled/app)', s => /proxy_pass\s+http:\/\/127\.0\.0\.1:8001/.test(V(s).get('/etc/nginx/sites-enabled/app').s), ['sudo nano /etc/nginx/sites-enabled/app and change 8000 to 8001'], 'sudo nano /etc/nginx/sites-enabled/app'),
    g('Test config, then reload nginx', s => ok(s, /nginx\s+-t/) && ok(s, /systemctl\s+reload\s+nginx/), ['sudo nginx -t && sudo systemctl reload nginx'], 'sudo nginx -t && sudo systemctl reload nginx'),
    g('Verify HTTP 200 on the public URL', s => s.log.some(l => l.code === 0 && /^curl\s+.*app\.example\.com/.test(l.cmd) && s.world.vps.proxy.sites['app.example.com'].upstream === 8001), ['curl -I https://app.example.com'], 'curl -I https://app.example.com'),
  ] },
  { id: 't-cert', module: 11, title: 'HTTPS certificate expired', env: 'cert', blurb: 'Renewal fails because the firewall blocks port 80.', scenario: 'Browsers warn that the certificate has expired. Renewal does not work.', goals: [
    g('Reproduce the certificate error', s => s.log.some(l => /^curl\s+.*https/.test(l.cmd) && l.code !== 0), ['curl -I https://app.example.com'], 'curl -I https://app.example.com'),
    g('Try renewing and read why it fails', s => any(s, /certbot\s+renew/), ['sudo certbot renew'], 'sudo certbot renew'),
    g('Check the firewall rules', s => ok(s, /ufw\s+status/), ['sudo ufw status'], 'sudo ufw status'),
    g('Allow port 80 (needed for the Let\'s Encrypt HTTP challenge)', s => V(s).ufw.rules.includes('80/tcp'), ['sudo ufw allow 80/tcp'], 'sudo ufw allow 80/tcp'),
    g('Renew successfully and verify HTTPS works', s => V(s).proxy.sites['app.example.com'].cert === 'valid' && s.log.some(l => l.code === 0 && /^curl\s+.*https/.test(l.cmd)), ['sudo certbot renew, then curl -I https://app.example.com'], 'sudo certbot renew\ncurl -I https://app.example.com'),
  ] },
  { id: 't-disk', module: 11, title: 'No space left on device', env: 'disk', blurb: 'Disk 98% full because of old Docker data.', scenario: 'Deploys fail with "no space left on device". Find the cause and free space safely.', goals: [
    g('Check disk usage', s => ok(s, /^df\s+-\w*h/), ['df -h'], 'df -h'),
    g('See what Docker uses', s => ok(s, /docker\s+system\s+df/), ['docker system df'], 'docker system df'),
    g('Reclaim space from unused images (read the warning first)', s => V(s).disk.used < 15 && any(s, /docker\s+system\s+prune/), ['docker system prune -a asks for confirmation. Named VOLUMES are not removed unless --volumes.'], 'docker system prune -a\ny'),
    g('Confirm free space again', s => s.log.filter(l => /^df/.test(l.cmd)).length >= 2, ['df -h'], 'df -h'),
  ] },
  { id: 't-cpu', module: 11, title: 'One container eats the CPU', env: 'cpu', blurb: 'Shared VPS: contain a runaway container.', scenario: 'The VPS is slow. Find the culprit and limit it without touching the others.', goals: [
    g('Look at host load', s => ok(s, /^(top|htop|free)/), ['top'], 'top'),
    g('Find the container responsible', s => ok(s, /docker\s+stats/), ['docker stats --no-stream'], 'docker stats --no-stream'),
    g('Limit it to half a CPU (docker update) or stop it', s => { const c = ct(V(s), 'worker'); return !c || c.status !== 'running' || c.cpu <= 60; }, ['docker update --cpus 0.5 worker'], 'docker update --cpus 0.5 worker'),
    g('Verify the others were not touched', s => running(V(s), 'web') && running(V(s), 'cache'), ['docker ps'], 'docker ps'),
  ] },
];
export const labById = id => LABS.find(l => l.id === id);
