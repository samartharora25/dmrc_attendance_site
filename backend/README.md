# DMRC Attendance Backend

## Run

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
python app.py
```

Backend starts at `http://127.0.0.1:5050`.

## Endpoints

- `POST /register` with multipart form fields: `image`, `name`, `empId`
- `POST /recognize` with multipart form field: `image`

