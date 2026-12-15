import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 8, title: 'Networking and HTTPS', icon: '🌐', blurb: 'How requests travel from a browser to your container, and how to protect them.',
  lessons: [
    { id: '8.1', title: 'Localhost, container networking and port mappings', level: 'Beginner', time: 15, diagram: 'network',
      objectives: ['Explain what localhost means inside and outside a container', 'Describe bridge networks and published ports', 'Choose which interface to bind'],
      sections: [
        { h: 'localhost is relative', html: h`<p><code>localhost</code> (127.0.0.1) always means "this very machine/namespace". Inside a container it is the <em>container</em>, not the host and not another container. So:</p><ul><li>An app must listen on <code>0.0.0.0</code> inside its container; if it listens on <code>127.0.0.1</code>, published ports show <em>Empty reply from server</em>.</li><li>A web container reaches its database at <code>db:5432</code> (service name), not <code>localhost:5432</code>.</li></ul>` },
        { h: 'Docker networks and publishing', html: h`<p>By default containers join a <strong>bridge</strong> network with private addresses (like 172.17.0.x). Docker adds NAT rules so that <code>-p 8080:80</code> forwards host port 8080 to the container. Containers in the same user-defined network (Compose default) resolve each other by name.</p><table><tr><th>Mapping</th><th>Reachable from</th></tr><tr><td><code>8000:8000</code></td><td>Anywhere that can reach the host (all interfaces)</td></tr><tr><td><code>127.0.0.1:8000:8000</code></td><td>Only the same host (e.g. a reverse proxy)</td></tr><tr><td>(none)</td><td>Only containers on the same network</td></tr></table>` },
      ],
      terms: [['Loopback', '127.0.0.1, only this machine.'], ['Bridge network', 'Docker private virtual network.'], ['NAT', 'Address translation used for published ports.']],
      mistakes: ['Using localhost for another container.', 'Binding the app to 127.0.0.1 in the container.', 'Publishing everything to 0.0.0.0.'],
      quiz: [{ q: 'From the web container, how to reach the database service?', o: ['localhost:5432', 'db:5432', '127.0.0.1:5432', 'host:5432'], a: 1, why: 'Use the service name.' }, { q: '127.0.0.1:8000:8000 means...', o: ['Open to the internet', 'Reachable only from the host itself', 'Container-only', 'Invalid'], a: 1, why: 'Loopback binding.' }],
      summary: ['localhost is local to each namespace.', 'Apps listen on 0.0.0.0 in containers.', 'Publish narrowly; use service names between containers.'],
      refs: refs('network', 'firewalls', 'composeFile') },
    { id: '8.2', title: 'DNS records and domain names', level: 'Beginner', time: 14, diagram: 'dns',
      objectives: ['Explain how a name becomes an IP', 'Create the right A/AAAA/CNAME record', 'Check records with dig'],
      sections: [
        { h: 'How DNS works', html: h`<p>People use names, computers use IP addresses. A <strong>recursive resolver</strong> (your ISP or 1.1.1.1/8.8.8.8) asks the <strong>root</strong>, then the <strong>TLD</strong> (.com) servers, then the domain's <strong>authoritative</strong> name server, and caches the answer for its <strong>TTL</strong> seconds. That caching is why changes take time to appear.</p><table><tr><th>Record</th><th>Purpose</th></tr><tr><td><code>A</code></td><td>name → IPv4 address</td></tr><tr><td><code>AAAA</code></td><td>name → IPv6 address</td></tr><tr><td><code>CNAME</code></td><td>name → another name (alias)</td></tr><tr><td><code>MX</code>, <code>TXT</code></td><td>mail routing; verification text</td></tr></table><p>To host an app: create an <code>A</code> record for <code>app.example.com</code> pointing to the VPS public IP (at your registrar or DNS host). <code>example.com</code> is reserved for documentation (RFC 2606), which is why we use it.</p><pre data-lang="bash">dig +short app.example.com
dig app.example.com A</pre><pre data-lang="powershell">Resolve-DnsName app.example.com -Type A     # Windows PowerShell</pre>` },
        { h: 'Common DNS mistakes', html: h`<ul><li>Pointing at an old IP, or forgetting <code>www</code>.</li><li>Expecting an instant change (check the TTL).</li><li>Wrong record type (CNAME at the zone apex is not allowed in standard DNS).</li><li>Certificate requests failing because the name does not point to your server yet.</li></ul>` },
      ],
      terms: [['Resolver', 'Server that looks names up for you.'], ['Authoritative server', 'Holds the real records for a zone.'], ['TTL', 'How long an answer may be cached.']],
      mistakes: ['Testing before propagation.', 'Using a CNAME where an A is needed.'],
      quiz: [{ q: 'Which record maps a name to an IPv4 address?', o: ['A', 'AAAA', 'MX', 'TXT'], a: 0, why: 'A = address (IPv4).' }, { q: 'You changed an A record 2 minutes ago and see the old IP. Why?', o: ['DNS is broken', 'Cached answers live until TTL expires', 'You need a new domain', 'The server is down'], a: 1, why: 'Resolvers cache.' }],
      summary: ['Resolver → root → TLD → authoritative.', 'A record points the name to the VPS IP.', 'TTL explains delays.'],
      refs: refs('rfc1034', 'rfc2606', 'msPs'), lab: 't-dns' },
    { id: '8.3', title: 'Reverse proxies: Nginx and Caddy', level: 'Intermediate', time: 18, diagram: 'proxy',
      objectives: ['Explain what a reverse proxy does', 'Read a minimal Nginx and Caddy configuration', 'Understand 502 Bad Gateway'],
      sections: [
        { h: 'Why a reverse proxy', html: h`<p>A <strong>reverse proxy</strong> sits in front of your apps. It listens on ports 80/443, terminates HTTPS, and forwards requests to the right app by hostname. One server can host many apps behind one proxy, and your app containers can stay on <code>127.0.0.1</code>.</p>` },
        { h: 'Nginx example', html: h`<pre data-lang="nginx">server {
    listen 80;
    server_name app.example.com;

    location / {
        proxy_pass http://127.0.0.1:8000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}</pre><pre data-lang="bash">sudo nginx -t                  # test the configuration first
sudo systemctl reload nginx    # apply without dropping connections</pre>` },
        { h: 'Caddy example', html: h`<pre data-lang="caddy">app.example.com {
    reverse_proxy 127.0.0.1:8000
}</pre><p>Caddy obtains and renews HTTPS certificates automatically for names that point to the server (ports 80 and 443 must be reachable). It is the shortest path for beginners; Nginx is ubiquitous and flexible.</p>` },
        { h: 'Understanding 502', html: h`<p><strong>502 Bad Gateway</strong> means the proxy is fine but the <em>upstream</em> app did not answer: wrong <code>proxy_pass</code> port, app crashed, app bound to the wrong interface, or a different Compose network. Check <code>docker ps</code>, <code>docker logs</code>, and <code>curl</code> the upstream directly from the server. (504 = upstream too slow.)</p>` },
      ],
      terms: [['Upstream', 'The backend the proxy forwards to.'], ['TLS termination', 'Proxy decrypts HTTPS and speaks HTTP to the app.'], ['proxy_pass', 'Nginx directive naming the upstream.']],
      mistakes: ['proxy_pass to the wrong port.', 'Not testing nginx -t before reload.', 'Leaving the app port open to the world as well.'],
      quiz: [{ q: 'A 502 from nginx usually means...', o: ['DNS failed', 'The upstream app did not respond', 'Certificate expired', 'Firewall blocked ssh'], a: 1, why: 'Nginx reached, upstream failed.' }, { q: 'Which is correct before reloading nginx?', o: ['sudo nginx -t', 'rm -rf /etc/nginx', 'docker prune', 'ufw disable'], a: 0, why: 'Validate config first.' }],
      summary: ['Proxy listens on 80/443, forwards to apps.', 'Nginx: proxy_pass; Caddy: reverse_proxy.', '502 = check the upstream.'],
      refs: refs('nginx', 'nginxProxy', 'caddy', 'caddyProxy', 'mdn502'), lab: 't-502' },
    { id: '8.4', title: 'HTTPS, TLS certificates and firewalls', level: 'Intermediate', time: 18, diagram: 'https',
      objectives: ['Explain what a certificate proves', 'Describe how Let\'s Encrypt validates a domain', 'Expose only necessary services'],
      sections: [
        { h: 'HTTPS and TLS', html: h`<p><strong>HTTPS</strong> is HTTP inside <strong>TLS</strong>. During the handshake the server presents a <strong>certificate</strong> signed by a trusted <strong>certificate authority (CA)</strong>, proving the visitor is talking to the owner of that domain and enabling encryption. Certificates expire (Let's Encrypt: 90 days) so renewal must be automatic.</p><p>Let's Encrypt checks you control the domain via an <strong>HTTP-01 challenge</strong>: it fetches a token from <code>http://yourdomain/.well-known/acme-challenge/...</code> on <strong>port 80</strong>. So the DNS must point to your server and port 80 must be open, even if you only serve HTTPS afterwards.</p><pre data-lang="bash">sudo certbot renew          # certbot (e.g. with nginx)
curl -I https://app.example.com</pre>` },
        { h: 'Common certificate problems', html: h`<table><tr><th>Symptom</th><th>Cause</th></tr><tr><td>"certificate has expired"</td><td>Renewal failing (firewall port 80, DNS, timer not running)</td></tr><tr><td>Name mismatch</td><td>Certificate issued for another hostname</td></tr><tr><td>Challenge timeout</td><td>Port 80 blocked or wrong DNS</td></tr><tr><td>Browser warns "not secure"</td><td>Self-signed or untrusted certificate</td></tr></table>` },
        { h: 'Firewall: expose only what is needed', html: h`<p>Open: 22 (SSH, ideally limited), 80, 443. Keep databases, admin panels and app ports internal (<code>127.0.0.1</code>). Remember Docker-published ports can bypass ufw, so bind carefully.</p><pre data-lang="bash">sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status</pre>` },
      ],
      terms: [['TLS', 'Protocol that encrypts and authenticates connections.'], ['CA', 'Authority that signs certificates.'], ['ACME', 'Protocol used to automate certificates.']],
      mistakes: ['Blocking port 80 and breaking renewals.', 'Ignoring expiry warnings.', 'Exposing database ports.'],
      quiz: [{ q: 'Why must port 80 be reachable for Let\'s Encrypt HTTP-01?', o: ['It serves the site', 'The CA fetches a challenge file over HTTP', 'ufw requires it', 'Browsers need it'], a: 1, why: 'Validation happens on port 80.' }, { q: 'What does a certificate prove?', o: ['The app has no bugs', 'The server controls that domain name', 'The server is fast', 'Data is backed up'], a: 1, why: 'Identity of the domain holder, via a CA.' }],
      summary: ['Certificates bind a domain to a key, signed by a CA.', 'Renewal needs DNS + port 80.', 'Open only SSH/80/443.'],
      refs: refs('leHow', 'certbot', 'rfc8446', 'ufw', 'firewalls'), lab: 't-cert' },
  ],
};
