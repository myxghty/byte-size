# Byte-sized trivia
[Byte-sized trivia](https://byte-size-pi.vercel.app/) is a trivia game based around tech, 10 questions 15 seconds for each question with streaks and a leaderboard. Think you know tech? try the byte-sized trivia and climbs the leaderboard

## How it works
The page is HTML, CSS and JavaScript. A Flask server runs the game and the questions, games, scores and the leaderboard are kept in a Supabase database.

## How to install

### 1. Database (Supabase, free)
1. Make a project on [supabase.com](https://supabase.com).
2. In the **SQL Editor**, run `schema.sql`.
3. Run `sample_questions.sql`, then add your own questions the same way (at least 10).
4. In **Project Settings → API Keys**, copy the **secret key**. In **Data API**, copy the **project URL**.
 
### 2. Run it locally
```bash
git clone https://github.com/myxghty/byte-size.git
cd byte-size
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements.txt
```
 
Make a file called `.env` (it is in `.gitignore`, so it never gets committed):
```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_KEY=your-secret-key
```
The URL ends at `.supabase.co`, with nothing after it.
 
Start it:
```bash
python app.py
```
Then open http://localhost:5000.
 
### 3. Deploy to Vercel
1. Import the repo on [vercel.com](https://vercel.com).
2. Under **Settings → Environment Variables**, add `SUPABASE_URL` and `SUPABASE_KEY`.
3. Deploy. `vercel.json` sends every request to the Flask app.
 

 ## AI Disclosure
 AI was used in assisting the making of graphics of the quiz, animations, deployment and leaderboard

 Made by [Shesanth M](https://github.com/myxghty)
