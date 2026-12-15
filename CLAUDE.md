# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Personal address book web app, built as a 4-person student group project (SDN302). UI text, code comments, commit messages and the README are in **Vietnamese**; keep it that way. `README.md` has the full API contract, the Excel format and the team split. Read it before changing endpoints.

## Commands

Backend (`server/`, needs MongoDB on `127.0.0.1:27017`; copy `.env.example` to `.env`):

```bash
npm run dev                # nodemon on port 5000; predev frees the port from a stale copy of this server
npm test                   # all API tests (node:test, run one file at a time)
node --test test/groups.test.js                          # one test file
node --test --test-name-pattern="thùng rác" test/groups.test.js   # tests whose name matches
npm run db:setup           # create collections + validators + indexes (safe to re-run)
npm run db:seed            # sample data, only into an empty DB
npm run db:migrate-groups  # old DBs: groupId -> groupIds, update validators/indexes (safe to re-run)
```

Frontend (`client/`): `npm run dev` (port 5173, proxies `/api` to 5000, so there is no CORS setup) and `npm run build`. There is no linter and there are no client tests. Delete `client/dist/` after a verification build; it is gitignored.

The repo lives on OneDrive, so file watching needs polling (`nodemon --legacy-watch`). Do not swap it for `node --watch`, which misses changes here.

## Architecture

**Server** (Express 5 + Mongoose, ES modules). The flow is `routes/index.js` → `routes/<module>.routes.js` → `controllers/<module>.controller.js`. `app.js` only builds the app (`createApp()`), and `server.js` connects to the DB, starts the trash purge job and listens. Tests reuse `createApp()`.

- **Response contract**: `{ success: true, data }` on success. Errors are `{ success: false, code, message, errors: [{ field, message }] }`. Controllers `throw new AppError(status, code, message, errors)`; Express 5 catches async throws and `middlewares/errorHandler.js` formats them. The handler also maps Mongo duplicate-key `11000` to 409, and Mongoose validation errors, cast errors and MongoDB validator rejections (`121`) to 400. The client's `api/http.js` unwraps `data` and throws the error shape.
- **Route order matters**: `historyRoutes` is mounted at `/api` *before* `/contacts` so `/contacts/:contactId/history` is not caught by `/contacts/:id`. In `contact.routes.js`, fixed paths (`/trash`, `/trash/restore`...) must stay above `/:id`. Each routes file starts with a comment listing its endpoints; update it when you change one.
- **Soft delete**: active contacts have `deletedAt: null`; trash is `deletedAt: { $ne: null }`. Every query on active contacts must filter on this. `services/trash.service.js` hard-deletes contacts trashed more than 30 days ago, plus their history, every hour. MongoDB is standalone (no transactions), so `purgeTrashed` deletes with conditional filters and then removes history only for contacts that were actually deleted. Follow the same pattern for multi-collection writes.
- **Normalization is shared**: `utils/normalize.js` produces `nameSearch` (accent-free, lowercase), `phones[].normalized` (`+84` → `0`, digits only) and `emails[].normalized`. Both the API and the Excel import must use it, or the unique index `uniq_phone_normalized` stops catching duplicates. That index also counts contacts in the trash. Duplicates inside one contact are checked in the controller, because a multikey unique index does not catch them.
- **Schema lives in three places**: the Mongoose models in `models/`, the MongoDB `$jsonSchema` validators in `db/validators.js`, and the index names declared in the models. `autoIndex` and `autoCreate` are off (`config/db.js`). `db/setup.js` creates missing collections and indexes but **never updates the validator of an existing collection**. Changing a validator on an existing DB needs a `collMod` script; `scripts/migrate-group-ids.js` is the example. Never use `syncIndexes()`, because it drops indexes the model does not declare.
- **Groups**: `contact.groupIds` holds at most `MAX_GROUPS_PER_CONTACT` (3) ids, with no duplicates (`models/Group.js`). Group names are unique by `nameSearch`. Deleting a group `$pull`s it from every contact, including trashed ones.

**Client** (React 19 + React Router 7, plain CSS in `index.css` using CSS variables). Each page is one file in `pages/`; the README says which member owns it. `utils/contactInfo.js` holds the birthday and history-type helpers shared by the list and detail pages.

- `PUT /api/contacts/:id` replaces the whole contact. The list page's star toggle and bulk actions build a full body in `getContactUpdateBody` (`ContactListPage.jsx`). A new Contact field must be added there too, or those actions will wipe it.
- `MAX_GROUPS` is duplicated as a client constant in `ContactFormPage.jsx` and `ContactListPage.jsx`.

## Tests

`server/test/helpers.js` (`startTestServer`) connects to a fresh random DB, `personal_address_book_test_<hex>`, on the same Mongo server as `MONGODB_URI`. It runs `setupDatabase`, so validators and indexes are live in tests, and serves the app on a random port. `clear()` empties the collections between tests, and `stop()` drops the DB; it refuses to drop any DB whose name lacks the test prefix. Tests therefore need a running MongoDB but never touch the real data. `excel.test.js` builds `.xlsx` buffers with exceljs and posts them through `apiRaw`.

## Conventions

- Each member works on their own branch (`feature/...`) and opens a PR into `main`. Never push directly to `main`. Never commit `server/.env`.
- Check with the README's team split before reworking another member's page or module. README rule: DB structure changes (models, validators, indexes) go through person 1.
- Git checks files out with CRLF in the working tree. A script that edits files by matching exact strings must handle `\r\n`.
