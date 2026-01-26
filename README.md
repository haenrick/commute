# 🚗 CommuteSync

**CommuteSync** is a minimalist mobile dashboard designed for commuters traveling between Hannover and Braunschweig. It aggregates real-time traffic data, fuel prices, and weather information into a clean, single-page web application.

## 🚀 Features

- **Real-Time Traffic Check:** Automatically compares travel times for the A2 motorway and alternative routes (B65, A39).
- **Smart Direction Switch:** Toggle logic between morning commute (H ➔ BS) and evening return (BS ➔ H) with a single click.
- **Fuel Radar:** Identifies the cheapest gas station along the route using the Tankerkönig API.
- **Weather Integration:** Displays current temperature and precipitation probability for the relevant commute section.
- **Mobile First:** Optimized as a Progressive Web App (PWA) for iPhone (Add to Homescreen).

## 🛠 Tech Stack

- **Frontend:** HTML5, Tailwind CSS, Alpine.js
- **Backend/Hosting:** Netlify (Serverless Functions for secure API handling)
- **APIs:** - Google Maps (Distance Matrix & Static Maps)
  - Tankerkönig (Fuel Prices)
  - Open-Meteo (Weather Data)

## 📦 Setup & Deployment

1. **Clone the Repository:**
   ```bash
   git clone [https://github.com/YOUR_USER/commutesync.git](https://github.com/YOUR_USER/commutesync.git)
Environment Variables: To enable fuel price tracking, add the following variable in your Netlify dashboard under Site configuration > Environment variables:
TK_API_KEY: Your personal API key from Tankerkönig.
Google Maps Integration: Your Google API key must be embedded directly in the index.html within the script tag.
Going Live: Every push to the main branch on GitHub triggers an automatic deployment via the Netlify integration.

📈 Workflow

We use a branching model to ensure stable updates:
Feature Branches: Develop new features or design changes in a separate branch.
Deploy Previews: GitHub Pull Requests automatically generate Netlify Deploy Previews.
Merging: Code is merged into the main branch only after verifying the preview.

---

Built to optimize the daily commute.
