import { refs } from './refs.js';
const h = String.raw;
export default {
  id: 12, title: 'Final practical project', icon: '🏁', blurb: 'Show that you can deploy, update, back up and recover, with no real server required.',
  lessons: [
    { id: '12.1', title: 'Assessment briefing and checklist', level: 'Advanced', time: 10,
      objectives: ['Know what the final assessment covers', 'Prepare with the checklist'],
      sections: [
        { h: 'What you will do', html: h`<p>The assessment has two parts, both in the browser:</p><ol><li><strong>Written check</strong>: a 24-question quiz drawn from every module (pass mark 80%).</li><li><strong>Practical lab</strong> (<em>Final project</em>): in the simulated laptop and VPS you will create and install an SSH key, configure the firewall safely, clone the app, create a private <code>.env</code>, start the stack, verify HTTPS health, generate data, back it up, update to version 2.0 without losing data, then run a disaster drill: delete the volume and restore it from your backup.</li></ol>` },
        { h: 'Self-check', html: h`<ul><li>I can explain why the private key is never shared.</li><li>I verify fingerprints and never type yes blindly.</li><li>I understand the difference between an image, a container and a volume.</li><li>I know which commands destroy data (<code>rm -r</code>, <code>down -v</code>, <code>prune</code>).</li><li>I can read <code>docker logs</code> and fix the cause.</li><li>I would ask permission before changing a shared server.</li></ul><div class="callout tip">Hints are available for every goal. Using them is fine while learning; the lab records whether you used solutions.</div>` },
      ],
      terms: [], mistakes: ['Rushing: the lab checks the real simulated state, not just typed commands.'],
      quiz: [{ q: 'In the disaster drill, what do you restore the data from?', o: ['The container', 'Your backup archive', 'Docker Hub', 'The image'], a: 1, why: 'Volumes deleted with down -v exist only in backups.' }],
      summary: ['Quiz (80%) + practical lab.', 'Everything is simulated; nothing touches a real server.'], refs: refs('composeProd', 'dockerCli', 'sshManual'), lab: 'final' },
  ],
};
