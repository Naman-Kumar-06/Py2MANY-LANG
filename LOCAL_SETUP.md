# How to Run Py2Many Web Transpiler Locally

Follow these steps to set up and run the project on your local machine.

## Prerequisites

1.  **Node.js (v20 or later)**: For the web server and frontend.
2.  **Python (3.11 or later)**: Required for the `py2many` transpiler.
3.  **PostgreSQL**: For the transpilation history.

## Setup Instructions

### 1. Clone or Download
Download the project files to a directory on your computer.

### 2. Backend Setup
1.  Open a terminal in the project root.
2.  Install Node.js dependencies:
    ```bash
    npm install
    ```
3.  Set up your PostgreSQL database and create a `.env` file in the root with your connection string:
    ```env
    DATABASE_URL=postgresql://user:password@localhost:5432/your_database
    ```
4.  Push the database schema:
    ```bash
    npm run db:push
    ```

### 3. Python & py2many Setup
1.  Ensure Python is installed.
2.  Install `py2many`:
    ```bash
    pip install py2many
    ```
3. Verify it works:
    ```bash
    python -m py2many --version
    ```

### 4. Running the Application
1.  Start the development server (runs both frontend and backend):
    ```bash
    npm run dev
    ```
2.  Open your browser and navigate to:
    ```
    http://localhost:5000
    ```

## Project Structure
- `client/`: React frontend source code.
- `server/`: Express backend source code.
- `shared/`: Shared TypeScript types and API routes.
- `temp/`: Temporary directory used during transpilation.

## Windows Specifics
On Windows, if `python3` is not recognized, the application is configured to automatically try the `python` command instead. Ensure Python is added to your system's PATH.
