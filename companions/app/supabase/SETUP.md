# Switching on accounts (free Supabase plan)

About 10 minutes. Costs £0. Do this on the **Oberonandomegaid** GitHub login.
You type your own passwords. Never paste a password, or the **secret** key, into chat.

## 1. Make the Supabase account
1. Go to **supabase.com** and press **Start your project**.
2. Press **Continue with GitHub** and sign in as **Oberonandomegaid**.
3. If asked to make an organisation: name it **Oberon & Omega**, type **Personal**, plan **Free**. Press **Create organization**.

## 2. Make the project
1. Press **New project**.
2. Name: **your-story**
3. Database password: press **Generate a password**. You won't need it for the app, but keep it somewhere safe.
4. Region: **West EU (London)** (or the nearest one offered).
5. Press **Create new project**. Wait about two minutes until it says it's ready.

## 3. Add the database rules
1. In the left menu, press **SQL Editor**.
2. Press **New query** (or the **+**).
3. Open `schema.sql`, select everything, copy it, and paste it into the big box.
4. Press **Run**. You should see **Success. No rows returned**. (Some grey "notice" lines are fine.)

## 4. Let people sign up without an email check
Supabase's free email sender only mails the project's own team, so players couldn't confirm their email.
1. In the left menu, press **Authentication**.
2. Press **Sign In / Providers** (it may say **Providers**), then **Email**.
3. Turn **Confirm email** **off**. Press **Save**.

## 5. Send me the two public values
1. Press the **Connect** button at the top (or **Project Settings → API Keys**).
2. Copy the **Project URL** (looks like `https://abcd1234.supabase.co`).
3. Copy the **Publishable key** (starts `sb_publishable_`). If you only see an **anon public** key, that one is fine too.
4. Paste both into the chat.

**Do not** copy the **secret** key or the **service_role** key. Those stay in Supabase.

Both values above are meant to be public: the database rules from step 3 decide who can see what.

## Good to know
- A free project goes to sleep after about a week with nobody using it. Open the Supabase dashboard and press **Restore** to wake it.
- Lost passwords can't be reset by email yet. That needs a free email sender, which we can add later.

## Updating the rules later
When a new room needs new database rules (for example the **Annals of History**), the app's `schema.sql` changes.
1. Open **SQL Editor** in Supabase and press **New query**.
2. Paste the whole, newest `schema.sql` and press **Run**. It's safe to run again: nothing already saved is lost.
3. For the **Hallowed Halls**, then paste the private `shrines.sql` kept with the project (never in this repository) into a new query and press **Run**. It sets out the shrines (each god's name is what players type), and is safe to run again.
