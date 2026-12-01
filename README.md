# FusionX Computer Science – Class 12 CBSE Practice Website

Self-contained website and dataset for Class 12 CBSE Computer Science.

## Structure
- `website/`: Complete standalone static website.
  - `index.html`: Computer Science portal home page.
  - `computer-cbse-c.html`: CBSE C Paper (157 questions).
  - `computer-cbse.html`: CBSE Paper (157 questions).
  - `computer-simple.html`: Simple Paper (181 questions).
  - `dashboard.html`: Learning analytics & question revision review.
  - `computer_*_data.js`: Question bank data.
  - `images/`: Images for computer-cbse, computer-cbse-c, computer-simple.
- `dataset/`:
  - Source workbooks for all 3 paper sets from `computer/`.
- `server.py`: Dedicated local server on port 8004.

## Run Locally
```bash
python server.py
# Open http://localhost:8004
```
