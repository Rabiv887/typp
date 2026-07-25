
  # শব্দের ইমেজ তৈরি করুন

  This is a code bundle for শব্দের ইমেজ তৈরি করুন. The original project is available at https://www.figma.com/design/EBKKYzQmj7M4qwgN4lyY40/%E0%A6%B6%E0%A6%AC%E0%A7%8D%E0%A6%A6%E0%A7%87%E0%A6%B0-%E0%A6%87%E0%A6%AE%E0%A7%87%E0%A6%9C-%E0%A6%A4%E0%A7%88%E0%A6%B0%E0%A6%BF-%E0%A6%95%E0%A6%B0%E0%A7%81%E0%A6%A8.

  ## Running the code

  Run `npm i` to install the dependencies.

  Run `npm run dev` to start the development server.
  

  ## Deploying to GitHub Pages

  This project is preconfigured for GitHub Pages via GitHub Actions.
  No code or data was changed — only build/deploy settings were added.

  ### Steps

  1. Create a new GitHub repository and push this project to it:

     ```bash
     git init
     git add .
     git commit -m "Initial commit"
     git branch -M main
     git remote add origin https://github.com/<your-username>/<your-repo>.git
     git push -u origin main
     ```

  2. In your repository on GitHub, open **Settings → Pages**.
     Under **Build and deployment → Source**, choose **GitHub Actions**.

  3. That's it. Every push to the `main` branch automatically builds the
     app and publishes it. You can also trigger a build manually from the
     **Actions** tab ("Deploy to GitHub Pages" → "Run workflow").

  4. When the workflow finishes, your app will be live at:

     ```
     https://<your-username>.github.io/<your-repo>/
     ```

  ### Notes

  - `vite.config.ts` uses `base: './'` so assets load correctly from the
    repository subpath. No further changes are needed regardless of the repo name.
  - `react` and `react-dom` are included as dependencies so the build works
    outside of Figma Make.
  - The deploy workflow lives in `.github/workflows/deploy.yml`.
