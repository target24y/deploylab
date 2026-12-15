import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 1, title: 'Linux fundamentals', icon: '🐧', blurb: 'The operating system almost every server runs, and the terminal you will use to control it.',
  lessons: [
    { id: '1.1', title: 'What Linux is and how its files are laid out', level: 'Beginner', time: 12,
      objectives: ['Explain what Linux and a distribution are', 'Compare Windows and Linux ideas (drives, paths, shells)', 'Recognise the main top-level directories'],
      sections: [
        { h: 'Linux in one minute', html: h`<p><strong>Linux</strong> is an operating-system <em>kernel</em>: the core program that talks to hardware and runs other programs. A <strong>distribution</strong> (Ubuntu, Debian, Fedora...) packages the kernel with tools, a package manager and defaults. This course uses <strong>Ubuntu Server</strong> because it is very common on rented servers (VPS) and well documented.</p><p>Servers use Linux mostly because it is stable, free, light on memory, and easy to control remotely through text commands. You do not need a desktop: you connect through a terminal.</p>` },
        { h: 'Windows vs Linux: the differences that trip people up', html: h`<table><tr><th></th><th>Windows</th><th>Linux</th></tr><tr><td>Path separator</td><td><code>C:\Users\you</code></td><td><code>/home/you</code> (forward slash)</td></tr><tr><td>Drives</td><td>C:, D: ...</td><td>One tree starting at <code>/</code>; disks are "mounted" into it</td></tr><tr><td>Case</td><td>Not case-sensitive</td><td><code>App.py</code> and <code>app.py</code> are different files</td></tr><tr><td>Admin</td><td>Administrator / UAC</td><td><code>root</code> user, or <code>sudo</code> for one command</td></tr><tr><td>Main shell</td><td>PowerShell / CMD</td><td>Bash</td></tr><tr><td>Line endings</td><td>CRLF</td><td>LF (a script with CRLF can fail on Linux)</td></tr></table><div class="callout warn"><strong>Do not mix the two shells.</strong> Commands in this course are labelled <span class="tag lin">Linux shell</span> or <span class="tag win">Windows PowerShell</span>. Typing a Linux command in PowerShell (or the reverse) is a classic source of confusing errors. For example, in Windows PowerShell 5.1 <code>curl</code> is an alias of <code>Invoke-WebRequest</code>, not the real curl program.</div>` },
        { h: 'The filesystem map', html: h`<table><tr><th>Path</th><th>What lives there</th></tr><tr><td><code>/</code></td><td>The root of everything</td></tr><tr><td><code>/home</code></td><td>One folder per user (<code>/home/deploy</code>)</td></tr><tr><td><code>/root</code></td><td>Home of the administrator user</td></tr><tr><td><code>/etc</code></td><td>System configuration (text files)</td></tr><tr><td><code>/var</code></td><td>Changing data: logs (<code>/var/log</code>), Docker data (<code>/var/lib/docker</code>)</td></tr><tr><td><code>/usr</code>, <code>/bin</code></td><td>Installed programs</td></tr><tr><td><code>/tmp</code></td><td>Temporary files</td></tr><tr><td><code>/srv</code>, <code>/opt</code></td><td>Site data, optional software</td></tr></table><p>You can read the official description with <code>man hier</code> on a real Linux machine (see the reference below).</p>`, adv: h`<p>On current Ubuntu, <code>/bin</code>, <code>/sbin</code> and <code>/lib</code> are symbolic links into <code>/usr</code> ("merged /usr"). Everything is a file in Linux: devices appear under <code>/dev</code> and kernel information under <code>/proc</code>.</p>` },
      ],
      terms: [['Kernel', 'Core of the OS that manages hardware and processes.'], ['Distribution', 'Kernel + tools + package manager, e.g. Ubuntu.'], ['Shell', 'Program that reads your typed commands (Bash).'], ['Root', 'The all-powerful administrator account.'], ['Mount', 'Attaching a disk into the single directory tree.']],
      mistakes: ['Assuming file names are not case-sensitive.', 'Pasting Windows paths (C:\\...) into Linux commands.', 'Logging in as root "because it is easier".'],
      quiz: [{ q: 'Which path is a valid Linux home directory for the user deploy?', o: ['C:\\Users\\deploy', '/home/deploy', '/users/deploy/C', '\\home\\deploy'], a: 1, why: 'Linux uses forward slashes and one tree starting at /. Home folders are under /home.' }, { q: 'Where is system configuration usually stored?', o: ['/tmp', '/etc', '/srv', '/dev'], a: 1, why: '/etc holds configuration files such as /etc/ssh/sshd_config.' }, { q: 'In Windows PowerShell 5.1, what is "curl"?', o: ['The real curl program', 'An alias of Invoke-WebRequest', 'A Linux-only command', 'A virtual machine'], a: 1, why: 'Windows PowerShell 5.1 maps curl to Invoke-WebRequest, so options differ from real curl.' }],
      summary: ['Linux is a kernel; Ubuntu is a distribution built around it.', 'One tree rooted at /, forward slashes, case-sensitive names.', 'Know where logs (/var/log) and configuration (/etc) live.'],
      refs: refs('ubuntuServer', 'hier', 'msWsl', 'msPs'), lab: 'nav' },
    { id: '1.2', title: 'Terminal navigation and working with files', level: 'Beginner', time: 15,
      objectives: ['Navigate with pwd, ls and cd', 'Create, read, copy, move and delete files safely', 'Translate between Linux commands and PowerShell cmdlets'],
      sections: [
        { h: 'Where am I? What is here?', html: h`<pre data-lang="bash">pwd              # print working directory
ls               # list files
ls -l            # long list: permissions, owner, size
ls -a            # include hidden files (names start with a dot)
cd projects/demo # change directory
cd ..            # go up one level
cd ~             # go to your home (or just: cd)
cat README.md    # print a file</pre><p>A <strong>relative path</strong> starts from where you are (<code>projects/demo</code>). An <strong>absolute path</strong> starts at the root (<code>/home/student/projects/demo</code>). <code>~</code> means your home directory.</p>` },
        { h: 'Creating, copying, moving, deleting', html: h`<pre data-lang="bash">mkdir -p site/css            # -p creates parent folders too
echo '&lt;h1&gt;Hello&lt;/h1&gt;' &gt; site/index.html   # &gt; writes (overwrites!)  &gt;&gt; appends
cp site/index.html site/index.bak
mv site/index.bak site/backup.html      # move OR rename
rm site/backup.html                     # delete: no recycle bin
rm -r old-folder                        # -r = recursive (folders)</pre><div class="callout danger"><strong>rm cannot be undone.</strong> Never run <code>rm -rf</code> with a path you did not read twice, and never with a variable that might be empty. In the practice terminal you can safely try it.</div>` },
        { h: 'Linux vs PowerShell', html: h`<table><tr><th>Task</th><th><span class="tag lin">Linux</span></th><th><span class="tag win">PowerShell</span></th></tr><tr><td>Where am I</td><td><code>pwd</code></td><td><code>Get-Location</code></td></tr><tr><td>List</td><td><code>ls</code></td><td><code>Get-ChildItem</code></td></tr><tr><td>Change dir</td><td><code>cd</code></td><td><code>Set-Location</code></td></tr><tr><td>Show file</td><td><code>cat</code></td><td><code>Get-Content</code></td></tr><tr><td>New folder</td><td><code>mkdir</code></td><td><code>New-Item -ItemType Directory</code></td></tr><tr><td>Copy / move / delete</td><td><code>cp / mv / rm</code></td><td><code>Copy-Item / Move-Item / Remove-Item</code></td></tr><tr><td>Environment variable</td><td><code>$HOME</code></td><td><code>$env:USERPROFILE</code></td></tr></table><p>PowerShell defines short aliases (<code>ls</code>, <code>cd</code>, <code>cat</code>) so some look the same, but their options differ: <code>ls -l</code> does not work in PowerShell.</p>` },
      ],
      terms: [['Relative path', 'Path from the current directory.'], ['Absolute path', 'Path from /.'], ['Redirect (>)', 'Send output into a file instead of the screen.'], ['Hidden file', 'Name begins with a dot.']],
      mistakes: ['Using > when you meant >> and overwriting a file.', 'Forgetting that rm has no undo.', 'Typing spaces in names without quotes.'],
      quiz: [{ q: 'Which command shows hidden files too?', o: ['ls -h', 'ls -a', 'ls -x', 'cd -a'], a: 1, why: '-a means "all", including names that start with a dot.' }, { q: 'What does "echo hi > a.txt" do if a.txt already exists?', o: ['Appends hi', 'Overwrites the content', 'Fails', 'Creates a.txt.bak'], a: 1, why: '> truncates the file first. Use >> to append.' }, { q: 'PowerShell equivalent of "pwd"?', o: ['Get-Location', 'Show-Path', 'Get-Dir', 'cd'], a: 0, why: 'Get-Location (alias pwd).' }],
      summary: ['pwd / ls / cd to see and move; cat to read.', 'mkdir -p, cp, mv, rm for files; rm is permanent.', 'Redirect with > (overwrite) and >> (append).'],
      refs: refs('ubuntuCli', 'msPs', 'manpages'), lab: 'files' },
    { id: '1.3', title: 'Users, groups, permissions and environment variables', level: 'Beginner', time: 18,
      objectives: ['Read an ls -l permission string', 'Use chmod and chown correctly', 'Explain root and sudo', 'Use environment variables and know why secrets go there'],
      sections: [
        { h: 'Users and groups', html: h`<p>Every file has an <strong>owner</strong> and a <strong>group</strong>. A user can belong to several groups (<code>groups deploy</code>). <strong>root</strong> (UID 0) ignores permission checks, so working as root means one typo can destroy the system. Use a normal account and <code>sudo</code> for single commands. Membership of the <code>docker</code> group is effectively root-level power: treat it that way.</p>` },
        { h: 'Reading permissions', html: h`<pre data-lang="bash">-rwxr-x---  1 deploy deploy  120 Dec 15 09:30 deploy.sh
 |||||||||
 ||| |||  others: r w x
 ||| group
 owner: r=read(4) w=write(2) x=execute(1)</pre><table><tr><th>Mode</th><th>Meaning</th><th>Typical use</th></tr><tr><td><code>600</code></td><td>owner read+write</td><td>private keys, .env</td></tr><tr><td><code>644</code></td><td>owner rw, everyone read</td><td>normal files, public keys</td></tr><tr><td><code>700</code></td><td>owner only (rwx)</td><td>~/.ssh, private folders</td></tr><tr><td><code>755</code></td><td>owner rwx, others rx</td><td>scripts, public folders</td></tr></table><pre data-lang="bash">chmod +x deploy.sh        # add execute permission
chmod 600 secrets/app.env # owner read/write only
sudo chown -R deploy:deploy /srv/app   # change owner and group</pre><p>For a <em>directory</em>, <code>x</code> means "may enter". Permission errors ("Permission denied") are among the most common problems in deployment.</p><div class="callout warn"><code>chmod 777</code> is never the right fix. It lets every user write the file. Find out who needs access and grant only that.</div>` },
        { h: 'Environment variables', html: h`<p>An <strong>environment variable</strong> is a named value handed to a program when it starts. Applications read configuration (database address, secret keys) from them, so the same code runs in development and production.</p><pre data-lang="bash">export SECRET_KEY=abc123     # for this shell and its children
echo $SECRET_KEY
env                          # list all
printenv HOME</pre><p>A file called <code>.env</code> is <em>not</em> read by Bash. Tools such as Docker Compose read it. Never commit real <code>.env</code> files to Git.</p>` },
      ],
      terms: [['UID/GID', 'Numeric user/group ids; names map to numbers.'], ['sudo', 'Run one command as root.'], ['Mode', 'Permission bits like 644.'], ['Environment variable', 'Named value passed to a process.']],
      mistakes: ['chmod 777 to "make it work".', 'Running everything as root.', 'Committing .env or key files to Git.', 'Forgetting that others may read 644 files.'],
      quiz: [{ q: 'What does chmod 600 file do?', o: ['Everyone can read it', 'Only the owner can read and write it', 'Makes it executable', 'Deletes it'], a: 1, why: '6 = read+write for the owner, 0 for group and others.' }, { q: 'Why is the docker group sensitive?', o: ['It slows the server', 'Its members can effectively gain root', 'It deletes images', 'It only allows reading logs'], a: 1, why: 'Anyone who controls the Docker daemon can mount host paths and act as root. Grant it carefully.' }, { q: 'Which file mode is right for an SSH private key?', o: ['777', '644', '600', '666'], a: 2, why: 'ssh refuses keys readable by others.' }],
      summary: ['rwx = 4+2+1 for owner, group, others.', 'Prefer sudo over a root login.', 'Configuration and secrets go in environment variables, never in Git.'],
      refs: refs('chmod', 'chown', 'ubuntuServer', 'twelveFactor'), lab: 'perms' },
    { id: '1.4', title: 'Processes, services and package management', level: 'Beginner', time: 14,
      objectives: ['List and understand processes', 'Check and control a service with systemctl', 'Install and update software with apt'],
      sections: [
        { h: 'Processes', html: h`<p>A running program is a <strong>process</strong> with a PID. <code>ps aux</code> lists them, <code>top</code> shows live CPU and memory use, <code>kill PID</code> asks one to stop. Containers are also just processes on the host, isolated by the kernel.</p><pre data-lang="bash">ps aux
top
df -h        # disk space
free -h      # memory</pre>` },
        { h: 'Services with systemd', html: h`<p>A <strong>service</strong> is a program started at boot and supervised by <strong>systemd</strong>. Control it with <code>systemctl</code>:</p><pre data-lang="bash">systemctl status ssh
sudo systemctl restart ssh
sudo systemctl enable docker   # start at boot</pre><p>Read why something failed with <code>journalctl -u NAME</code> (not simulated here, but available on real servers).</p>` },
        { h: 'Packages with apt', html: h`<pre data-lang="bash">sudo apt update              # refresh the list of available versions
apt list --upgradable
sudo apt upgrade             # install updates
sudo apt install -y htop tree</pre><div class="callout tip"><code>update</code> only downloads lists; <code>upgrade</code> installs updates. Installing a package may start a service: installing <code>nginx</code> also starts a web server on port 80, which can later clash with Docker or Caddy.</div>` },
      ],
      terms: [['PID', 'Process id.'], ['systemd', 'Service manager on Ubuntu.'], ['apt', 'Ubuntu package manager.']],
      mistakes: ['Forgetting sudo and then seeing "Permission denied" on apt.', 'Running apt upgrade without checking disk space.', 'Stopping a service on a shared server without asking.'],
      quiz: [{ q: 'Which command shows free disk space readably?', o: ['free -h', 'df -h', 'ps aux', 'ls -l'], a: 1, why: 'df reports filesystems; free reports memory.' }, { q: 'What does sudo apt update do?', o: ['Installs all updates', 'Refreshes package lists only', 'Reboots', 'Removes packages'], a: 1, why: 'upgrade installs; update refreshes the index.' }, { q: 'Who supervises services on Ubuntu?', o: ['cron', 'systemd', 'bash', 'docker'], a: 1, why: 'systemd manages units; you control it with systemctl.' }],
      summary: ['ps/top inspect processes; df/free inspect resources.', 'systemctl status/start/stop/restart/enable.', 'apt update then apt upgrade or apt install.'],
      refs: refs('systemctl', 'ubuntuServer', 'manpages'), lab: 'system' },
  ],
};
