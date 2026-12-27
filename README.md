# claude-studio-render

Render machinery only. There are no scripts, pictures, sound or videos here.

- Only the repo owner can start a job, using a sealed (encrypted) ticket.
- One machine reads a private [OpenMontage](https://github.com/calesthio/OpenMontage) project with a read-only key, has OpenMontage build and check it, and splits it into chunks. The other machines only receive the locked plan.
- The plan and every chunk are locked with `padlock.pub.pem` before they are saved, expire after one day, and are deleted straight after delivery.

`render.yml` plans and renders up to 20 chunks at once with HyperFrames. `join.yml` unlocks, joins, checks, runs OpenMontage's final review, delivers, and deletes the pieces.
