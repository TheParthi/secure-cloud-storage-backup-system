const drills = {
  file: [
    ['The file is safe in the bucket', 'Two PDFs are stored. Versioning is on, so the bucket keeps every earlier copy of each file.', 'Delete the file', 'stored', 'S3 console listing Bonafide_IITM.pdf and Personal.pdf', 'The bucket before the drill.'],
    ['The file is gone', 'Someone deletes Bonafide_IITM.pdf by mistake. The file list now shows only the other document.', 'Show versions', 'deleted', 'S3 console reporting one object successfully deleted, 78.9 KB', 'AWS confirms the deletion: one object, 78.9 KB.'],
    ['It was only hidden', 'S3 did not erase anything. It placed a delete marker on top, and the original is still underneath.', 'Remove the delete marker', 'versions', 'S3 console with versions shown: a 0 B delete marker above the original 78.9 KB file', 'With versions shown, the marker (0 B) sits above the original (78.9 KB).'],
    ['The file is back', 'Without the marker, the original is the current version again. Nothing had to be copied from a backup.', 'Run it again', 'versions', 'S3 console with versions shown, before the marker was removed', 'The marker that was removed. The project has no screenshot of the list afterwards.']
  ],
  disk: [
    ['The server has a disk and a snapshot', 'A snapshot is a copy of the disk stored separately. It was taken before anything went wrong.', 'Pull the disk', 'server', 'EC2 console showing Backup-Server running with 3 of 3 checks passed', 'The server used for the drill, running in Mumbai.'],
    ['The disk is gone', 'Detaching the disk stands in for a hardware failure. The server can no longer reach it.', 'Build a disk from the snapshot', 'detached', 'EC2 console message: successfully detached volume', 'AWS confirms the disk was detached.'],
    ['A new disk is ready', 'AWS builds a fresh disk from the snapshot. It is not connected to the server yet.', 'Attach the new disk', 'created', 'EC2 console message: successfully created volume, above the daily-ebs-backup snapshot', 'A new volume is created from the snapshot named daily-ebs-backup.'],
    ['The server has a disk again', 'The new disk is attached under the same device name, so the server finds it where the old one was.', 'Run it again', 'attached', 'EC2 console message: successfully attached volume to instance', 'AWS confirms the restored disk is attached.']
  ]
};
for (const [id, steps] of Object.entries(drills)) {
  const root = document.getElementById(id), q = s => root.querySelector(s);
  q('.dots').innerHTML = '<li></li>'.repeat(steps.length);
  const show = n => {
    const [title, body, button, img, alt, caption] = steps[n];
    root.dataset.step = n;
    q('.t').textContent = title; q('.b').textContent = body; q('.go').textContent = button;
    q('.shot').src = `img/${img}.webp`; q('.shot').alt = alt; q('figcaption').textContent = caption;
    q('.dots').querySelectorAll('li').forEach((d, i) => d.classList.toggle('on', i <= n));
  };
  q('.go').addEventListener('click', () => show((+root.dataset.step + 1) % steps.length));
  show(0);
}
