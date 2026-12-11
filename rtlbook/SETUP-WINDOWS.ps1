# ============================================================
# RTLBook - Windows First-Time Setup
# ============================================================

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "============================================="
Write-Host "        RTLBook Windows Setup"
Write-Host "============================================="
Write-Host ""

# ------------------------------------------------------------
# Project directories
# ------------------------------------------------------------

$ProjectRoot = $PSScriptRoot
$BackendPath = Join-Path $ProjectRoot "backend"
$FrontendPath = Join-Path $ProjectRoot "frontend"

Write-Host "Project root: $ProjectRoot"
Write-Host ""


# ============================================================
# 1. CHECK WINGET
# ============================================================

Write-Host "[1/8] Checking Windows Package Manager..."

if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Write-Host ""
    Write-Host "ERROR: winget is not installed or not available."
    Write-Host "Install/update 'App Installer' from Microsoft Store."
    Write-Host ""
    exit 1
}

Write-Host "OK: winget found."
Write-Host ""


# ============================================================
# 2. CHECK PYTHON
# ============================================================

Write-Host "[2/8] Checking Python..."

$PythonOK = $false

if (Get-Command python -ErrorAction SilentlyContinue) {

    try {
        $PythonVersionText = python --version 2>&1
        Write-Host "Found: $PythonVersionText"

        if ($PythonVersionText -match "Python (\d+)\.(\d+)\.(\d+)") {

            $Major = [int]$Matches[1]
            $Minor = [int]$Matches[2]

            if (($Major -gt 3) -or (($Major -eq 3) -and ($Minor -ge 11))) {
                $PythonOK = $true
            }
        }
    }
    catch {
        $PythonOK = $false
    }
}

if (-not $PythonOK) {

    Write-Host "Python 3.11+ not found."
    Write-Host "Installing Python 3.12..."

    winget install --id Python.Python.3.12 -e `
        --accept-package-agreements `
        --accept-source-agreements

    Write-Host ""
    Write-Host "Python was installed."
    Write-Host "Please CLOSE this PowerShell window and open a NEW one."
    Write-Host "Then run this setup script again."
    exit 0
}

Write-Host "OK: Suitable Python found."
Write-Host ""


# ============================================================
# 3. CHECK NODE.JS
# ============================================================

Write-Host "[3/8] Checking Node.js..."

$NodeOK = $false

if (Get-Command node -ErrorAction SilentlyContinue) {

    try {
        $NodeVersionText = node --version
        Write-Host "Found: Node.js $NodeVersionText"

        if ($NodeVersionText -match "v(\d+)") {

            $NodeMajor = [int]$Matches[1]

            if ($NodeMajor -ge 18) {
                $NodeOK = $true
            }
        }
    }
    catch {
        $NodeOK = $false
    }
}

if (-not $NodeOK) {

    Write-Host "Node.js 18+ not found."
    Write-Host "Installing Node.js LTS..."

    winget install --id OpenJS.NodeJS.LTS -e `
        --accept-package-agreements `
        --accept-source-agreements

    Write-Host ""
    Write-Host "Node.js was installed."
    Write-Host "Please CLOSE this PowerShell window and open a NEW one."
    Write-Host "Then run this setup script again."
    exit 0
}

Write-Host "OK: Suitable Node.js found."
Write-Host ""


# ============================================================
# 4. CHECK NPM
# ============================================================

Write-Host "[4/8] Checking npm..."

$NpmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue

if (-not $NpmCommand) {

    Write-Host "npm not found."
    Write-Host "Node.js installation appears incomplete."
    Write-Host ""
    exit 1
}

Write-Host "npm found."

# Use npm.cmd instead of npm.ps1.
# This avoids PowerShell execution-policy problems.
$Npm = "npm.cmd"

$NpmVersion = & $Npm --version
Write-Host "npm version: $NpmVersion"
Write-Host ""


# ============================================================
# 5. CHECK ICARUS VERILOG
# ============================================================

Write-Host "[5/8] Checking Icarus Verilog..."

$IcarusOK = $false

if (Get-Command iverilog -ErrorAction SilentlyContinue) {

    Write-Host "iverilog found."

    if (Get-Command vvp -ErrorAction SilentlyContinue) {
        Write-Host "vvp found."
        $IcarusOK = $true
    }
}

if (-not $IcarusOK) {

    Write-Host "Icarus Verilog not found."
    Write-Host "Installing Icarus Verilog..."

    winget install --id Icarus.Verilog -e `
        --accept-package-agreements `
        --accept-source-agreements

    Write-Host ""
    Write-Host "Icarus Verilog was installed."
    Write-Host "Please CLOSE this PowerShell window and open a NEW one."
    Write-Host "Then run this setup script again."
    exit 0
}

Write-Host "OK: Icarus Verilog found."
Write-Host ""


# ============================================================
# 6. POWERSHELL EXECUTION POLICY
# ============================================================

Write-Host "[6/8] Checking PowerShell execution policy..."

try {

    $Policy = Get-ExecutionPolicy -Scope CurrentUser

    if ($Policy -eq "Restricted" -or $Policy -eq "Undefined") {

        Write-Host "Updating CurrentUser execution policy..."

        Set-ExecutionPolicy `
            -Scope CurrentUser `
            -ExecutionPolicy RemoteSigned `
            -Force
    }

}
catch {

    Write-Host "WARNING: Could not change execution policy."
    Write-Host "Continuing..."
}

Write-Host "OK."
Write-Host ""


# ============================================================
# 7. BACKEND SETUP
# ============================================================

Write-Host "[7/8] Setting up backend..."

if (-not (Test-Path $BackendPath)) {
    Write-Host "ERROR: backend folder not found:"
    Write-Host $BackendPath
    exit 1
}

Set-Location $BackendPath

# ------------------------------------------------------------
# Create virtual environment
# ------------------------------------------------------------

if (-not (Test-Path ".\venv")) {

    Write-Host "Creating Python virtual environment..."

    python -m venv venv

}
else {

    Write-Host "Python virtual environment already exists."

}

# ------------------------------------------------------------
# Activate virtual environment
# ------------------------------------------------------------

& ".\venv\Scripts\Activate.ps1"

# ------------------------------------------------------------
# Upgrade pip
# ------------------------------------------------------------

python -m pip install --upgrade pip

# ------------------------------------------------------------
# Windows compatibility:
# uvloop does NOT support Windows.
# Remove it from requirements if present.
# ------------------------------------------------------------

$RequirementsFile = Join-Path $BackendPath "requirements.txt"

if (Test-Path $RequirementsFile) {

    $Requirements = Get-Content $RequirementsFile

    $HasUvloop = $Requirements |
        Where-Object { $_ -match "^\s*uvloop([<>=!~]|$)" }

    if ($HasUvloop) {

        Write-Host "Removing Windows-incompatible uvloop..."

        $Requirements |
            Where-Object { $_ -notmatch "^\s*uvloop([<>=!~]|$)" } |
            Set-Content $RequirementsFile
    }
}

# ------------------------------------------------------------
# Install backend packages
# ------------------------------------------------------------

Write-Host "Installing backend dependencies..."

python -m pip install -r requirements.txt

Write-Host "Backend setup complete."
Write-Host ""


# ============================================================
# 8. FRONTEND SETUP
# ============================================================

Write-Host "[8/8] Setting up frontend..."

if (-not (Test-Path $FrontendPath)) {
    Write-Host "ERROR: frontend folder not found:"
    Write-Host $FrontendPath
    exit 1
}

Set-Location $FrontendPath

if (-not (Test-Path ".\node_modules")) {

    Write-Host "Installing frontend dependencies..."

    & $Npm install

}
else {

    Write-Host "Frontend dependencies already installed."

}

Write-Host "Frontend setup complete."
Write-Host ""


# ============================================================
# FINAL VERIFICATION
# ============================================================

Write-Host "============================================="
Write-Host "        RTLBook Setup Complete"
Write-Host "============================================="
Write-Host ""

Write-Host "Python:"
python --version

Write-Host ""
Write-Host "Node.js:"
node --version

Write-Host ""
Write-Host "npm:"
& $Npm --version

Write-Host ""
Write-Host "Icarus Verilog:"
iverilog -V

Write-Host ""
Write-Host "VVP:"
vvp -V

Write-Host ""
Write-Host "============================================="
Write-Host "How to run RTLBook"
Write-Host "============================================="
Write-Host ""

Write-Host "TERMINAL 1 - Backend:"
Write-Host "cd `"$BackendPath`""
Write-Host ".\venv\Scripts\Activate.ps1"
Write-Host "uvicorn app.main:app --reload --port 8000"

Write-Host ""
Write-Host "TERMINAL 2 - Frontend:"
Write-Host "cd `"$FrontendPath`""
Write-Host "npm.cmd run dev"

Write-Host ""
Write-Host "Open:"
Write-Host "http://localhost:5173"
Write-Host ""