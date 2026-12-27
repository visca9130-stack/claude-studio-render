# claude-studio-render

Render machinery only. There are no scripts, pictures, sound or videos here.

- Only the repo owner can start a job, using a sealed (encrypted) ticket.
- Each machine reads a private project with a read-only key, works in temporary space, and is wiped by GitHub afterwards.
- Finished pieces are locked with `padlock.pub.pem` before they are saved, expire after one day, and are deleted straight after delivery.

`render.yml` makes the pieces (up to 12 picture and 8 sound machines). `join.yml` unlocks, joins, checks, delivers and deletes them.
