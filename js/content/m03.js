import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 3, title: 'Understanding VPS hosting', icon: '🖥️', blurb: 'What you are actually renting, and how to keep it healthy and safe.',
  lessons: [
    { id: '3.1', title: 'Servers, VPS and resources', level: 'Beginner', time: 12,
      objectives: ['Contrast physical, shared, VPS and dedicated hosting', 'Explain CPU, RAM, storage and bandwidth', 'Choose a sensible starter size'],
      sections: [
        { h: 'From hardware to VPS', html: h`<p>A <strong>physical server</strong> is a real machine. A <strong>virtual private server (VPS)</strong> is a slice of one, created with virtualisation: you get your own operating system, root access and fixed amounts of CPU, RAM and disk, while other customers share the same hardware. It costs less than a dedicated machine and is far more flexible than "shared web hosting", where you only upload files.</p><table><tr><th>Type</th><th>You control</th><th>Typical use</th></tr><tr><td>Shared hosting</td><td>Files only</td><td>Simple sites</td></tr><tr><td>VPS</td><td>Whole OS</td><td>Apps with Docker</td></tr><tr><td>Dedicated server</td><td>Whole machine</td><td>Heavy workloads</td></tr></table><p>Because hardware is shared, a noisy neighbour can slow you down, and <em>your</em> containers share your VPS with each other.</p>` },
        { h: 'The four resources', html: h`<ul><li><strong>CPU</strong> (vCPU cores): how much computing at once. Spikes during builds.</li><li><strong>RAM</strong>: working memory. When it runs out, the kernel may kill processes (out-of-memory killer). Docker builds and databases are RAM hungry.</li><li><strong>Storage</strong>: disks fill up with images, logs and databases.</li><li><strong>Bandwidth</strong>: data transferred per month; many providers cap it.</li></ul><div class="callout tip">A small app (Flask + SQLite or Postgres + reverse proxy) often runs on 1-2 vCPU and 1-2 GB RAM. Measure first, then resize.</div>` },
      ],
      terms: [['VPS', 'Virtual private server.'], ['vCPU', 'Virtual CPU core.'], ['OOM killer', 'Kernel feature that kills processes when RAM is exhausted.']],
      mistakes: ['Buying a huge plan before measuring.', 'Ignoring disk growth (logs, images).', 'Assuming backups are included.'],
      quiz: [{ q: 'What does a VPS give you that shared hosting does not?', o: ['Free domain', 'Your own operating system with root access', 'Unlimited bandwidth', 'No security work'], a: 1, why: 'A VPS is a virtual machine you administer.' }, { q: 'Which resource problem can make the kernel kill processes?', o: ['Bandwidth', 'RAM exhaustion', 'Disk speed', 'DNS'], a: 1, why: 'The OOM killer frees memory by terminating processes.' }],
      summary: ['VPS = your own OS on shared hardware.', 'Watch CPU, RAM, disk, bandwidth.', 'Start small, measure, resize.'],
      refs: refs('ubuntuServer', 'installUbuntu') },
    { id: '3.2', title: 'IP addresses, ports and picking a provider', level: 'Beginner', time: 14, diagram: 'ports',
      objectives: ['Tell public from private IPs', 'Explain what a port is', 'List what to compare when choosing a provider'],
      sections: [
        { h: 'IP addresses', html: h`<p>Every machine on a network has an IP address. <strong>Private</strong> ranges (<code>10.0.0.0/8</code>, <code>172.16.0.0/12</code>, <code>192.168.0.0/16</code>, defined in RFC 1918) are used inside homes and data centres and are not reachable from the internet. A VPS gets a <strong>public</strong> address. This course uses <code>203.0.113.10</code>, reserved by RFC 5737 for documentation, so it never points at a real machine.</p>` },
        { h: 'Ports', html: h`<p>An IP address finds the machine; a <strong>port</strong> (0-65535) finds the program. Well-known ones: 22 SSH, 80 HTTP, 443 HTTPS. Only one program can listen on a given port and address at a time ("address already in use"). Ports below 1024 normally need elevated privileges to bind.</p><pre data-lang="bash">ss -tlnp     # which program listens where (needs sudo for process names)</pre>` },
        { h: 'Choosing a provider', html: h`<ul><li>Region near your users, price, and what happens when you exceed bandwidth.</li><li>Snapshots/backups and how restoring works.</li><li>A <strong>web console</strong> (recovery access if you lock yourself out).</li><li>Firewall at provider level, IPv6, reputation and support.</li></ul><p>Common providers include Hetzner, DigitalOcean, Vultr, Linode (Akamai), OVHcloud and the big clouds. Compare current pricing on their own sites; this course does not endorse one.</p>` },
      ],
      terms: [['Public IP', 'Reachable from the internet.'], ['Private IP', 'Only inside a local network.'], ['Port', 'Number that selects a service on a host.'], ['Listening', 'A program waiting for connections on a port.']],
      mistakes: ['Opening database ports to the world.', 'Confusing a private IP with something reachable from outside.'],
      quiz: [{ q: 'Which is a private address?', o: ['203.0.113.10', '192.168.1.20', '8.8.8.8', '1.1.1.1'], a: 1, why: '192.168.0.0/16 is private (RFC 1918). 203.0.113.0/24 is a documentation range.' }, { q: 'Two programs listen on port 80 at 0.0.0.0. What happens?', o: ['Both work', 'The second fails: address already in use', 'They merge', 'Load balancing'], a: 1, why: 'A port can have one listener per address.' }],
      summary: ['IP picks the machine, port picks the program.', 'RFC 1918 ranges are private.', 'Pick providers by region, backups, console and price.'],
      refs: refs('rfc1918', 'rfc5737', 'iana') },
    { id: '3.3', title: 'Monitoring and basic server security', level: 'Intermediate', time: 16,
      objectives: ['Read CPU, memory and disk figures', 'Apply a basic hardening checklist', 'Understand isolation on shared servers'],
      sections: [
        { h: 'Resource monitoring', html: h`<pre data-lang="bash">uptime        # load average
top           # live processes (q to quit)
free -h       # memory
df -h         # disk
docker stats  # per-container CPU/RAM</pre><p>A load average above your number of CPU cores for long periods means the machine is saturated. Disk above ~85% deserves action <em>before</em> it reaches 100%.</p>` },
        { h: 'Baseline hardening checklist', html: h`<ol><li>Keys instead of passwords for SSH; no root login.</li><li>Firewall: allow only SSH, HTTP and HTTPS (<code>ufw</code>). Always allow SSH <em>before</em> enabling it.</li><li>Install security updates regularly (<code>unattended-upgrades</code> can automate them).</li><li>Run apps as non-root, publish only the ports you need.</li><li>Backups that you have actually restored once.</li></ol><pre data-lang="bash">sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable</pre><div class="callout warn">Docker edits the firewall itself. Ports published with <code>-p</code> can bypass ufw rules. Bind internal services to <code>127.0.0.1</code> and read the Docker firewall documentation.</div>` },
        { h: 'Isolation on a shared VPS', html: h`<p>Several applications can share one VPS. Give each its own Compose project, its own network and volumes, and limit memory/CPU so one cannot starve the rest. Never "just restart everything" or free disk with a global prune on a server that hosts other people's work: read what each command removes first.</p>` },
      ],
      terms: [['Load average', 'Average runnable processes over 1/5/15 minutes.'], ['ufw', 'Uncomplicated Firewall front-end.'], ['Hardening', 'Reducing attack surface.']],
      mistakes: ['Enabling ufw before allowing SSH (lockout).', 'Assuming ufw protects Docker-published ports.', 'No tested backup.'],
      quiz: [{ q: 'What must you do before "ufw enable" over SSH?', o: ['Reboot', 'Allow SSH', 'Install Docker', 'Disable keys'], a: 1, why: 'Otherwise the firewall drops your own session.' }, { q: 'Why bind a service to 127.0.0.1?', o: ['It is faster', 'Only the same machine can reach it', 'It enables HTTPS', 'It is required by Compose'], a: 1, why: 'Loopback is not reachable from outside.' }],
      summary: ['Monitor CPU, RAM, disk early.', 'Keys, firewall, updates, non-root, backups.', 'On shared hosts, limit and isolate.'],
      refs: refs('ufw', 'sshdConfig', 'firewalls', 'resources'), lab: 'deploy' },
  ],
};
