# Group CH_Tracker
- Ayisha Issaka
- Obeng Prince Konadu
- Firdaus Holaley Appekey 

# NEXORA

**Healthcare Capacity & Resource Optimisation Platform**

NEXORA is a decision-support dashboard for understanding health-system performance and coordinating hospital resources. It combines country-level health-system data with facility-level operational data for medicines, procurement, waste, utilities, and inter-facility resource sharing.

The platform is designed for responsible human review: dashboards and forecasts provide signals and recommendations, but no clinical, procurement, inventory, or transfer action is executed automatically.

> [!IMPORTANT]
> NEXORA is an advisory prototype, not a clinical information system or final medical, procurement, or safety authority. Use qualified human review and real validated data before operational decisions.

## Table of contents

- [What the application provides](#what-the-application-provides)
- [How the product is organised](#how-the-product-is-organised)
- [System overview](#system-overview)
- [How analysis and forecasting work](#how-analysis-and-forecasting-work)
- [Data sources and provenance](#data-sources-and-provenance)
- [CSV data import](#csv-data-import)
- [Using the application](#using-the-application)
- [Local development](#local-development)
- [Environment configuration](#environment-configuration)
- [Project structure](#project-structure)
- [Available scripts](#available-scripts)
- [Reports and exports](#reports-and-exports)
- [Data persistence and privacy](#data-persistence-and-privacy)
- [Limitations and governance](#limitations-and-governance)
- [Technology stack](#technology-stack)

## What the application provides

### Section A - Health-system intelligence

- Global health trends across spending, beds, ICU occupancy, emergency-department performance, elective waits, length of stay, workforce, vacancy, and burnout.
- Capacity-strain monitoring that compares ICU occupancy and emergency access performance.
- Pandemic and recovery tracking by quarter and phase.
- Resource-efficiency analysis covering spending, bed capacity, workforce, and patient-flow relationships.

### Section B - Facility resource intelligence

- Medicine inventory with stock thresholds, expiry risk, transactions, and storage metadata.
- Procurement workflow records with status, supplier, cost, delivery date, and human-review fields.
- Clinical-waste logging by category, quantity, method, and measurement basis.
- Water and electricity tracking with metered or estimated values.
- Inter-facility surplus and shortage listings, plus transfer requests that require authorised approval.

### Cross-cutting capabilities

- An executive overview that separates country-level trends from facility-level operational risks.
- Explainable forecast panels showing forecast value, directional change, confidence, and limiting conditions.
- CSV import with automatic table detection and column mapping.
- Data-source labels for organiser CSV data, built-in synthetic data, practice data, demonstration data, and user-entered data.
- Filtered CSV exports for health-system and facility operating reports.

## How the product is organised

The navigation is divided into three areas:

| Area | Modules | Primary level of analysis |
| --- | --- | --- |
| Executive summary | Overview | Cross-system summary |
| Section A - Health systems | Global Health, Capacity Strain, Pandemic Recovery, Resource Efficiency | Country / health-system level |
| Section B - Facility operations | Medicine Inventory, Procurement, Clinical Waste, Water and Energy, Resource Coordination | Facility / operational level |
| Analytics and governance | Reports, Research & Model Lab, Settings | Filtered exports, exploratory model results, and data management |

The Overview includes a compact Research & Model Lab snapshot, and the standalone **Research & Model Lab** fetches its read-only results from `public/research-model/results.json` and provides downloads of the original analysis files stored beside it. It is intentionally isolated from the active health dataset and facility records; it does not load the Python pickle or generate live predictions. Files in this public directory are downloadable by anyone who can access the deployed application.

The sidebar, active-module selection, and responsive navigation are managed by [src/components/Layout.tsx](src/components/Layout.tsx). [src/App.tsx](src/App.tsx) owns the active dataset and operational state, hydrates saved browser state, and routes navigation to module components.

## System overview

```mermaid
flowchart TD
    A[Built-in CSV files] --> D[CSV join engine]
    B[Organiser CSV uploads] --> D
    D --> E[Joined health-system records]

    F[Demonstration operational data] --> G[Operational state]
    H[User-entered facility data] --> G

    E --> I[App state]
    G --> I
    I --> J[Overview]
    I --> K[Health-system modules]
    I --> L[Facility modules]
    I --> M[Report exports]

    J --> N[Local browser forecasts]
    K --> N
    L --> N
    N --> O[Explainable human-review panels]

    I --> P[IndexedDB]
    P -->|localStorage fallback| I
```

NEXORA currently runs entirely in the browser. It has no application server, database service, authentication system, or remote analytics API required for normal operation.

## How analysis and forecasting work

### CSV joining

The country dataset is assembled from five logical tables:

1. `country`
2. `date`
3. `fact_health_performance`
4. `health_system`
5. `workforce`

The join engine converts records into a unified `JoinedHealthRecord` containing country, period, pandemic phase, capacity, patient-flow, spending, and workforce fields. Missing values remain `null`, and join/import warnings are retained for the user.

### Pandemic phase classification

The date/period table is classified into a pandemic phase:

- **Pre-pandemic**: before 2020
- **Acute pandemic**: 2020-2021
- **Recovery**: 2022-2023
- **Post-pandemic**: 2024 onward
- **Outside defined range**: no usable period classification

This classification is rule-based and is not a clinical or epidemiological determination.

### Summary statistics

Report and analysis panels use local descriptive statistics, including count, mean, median, minimum, maximum, standard deviation, Pearson correlation, and linear-regression results.

### Linear forecasting

The prototype forecast implementation uses linear regression over available chronological observations. It calculates:

- Forecast value
- R-squared-based confidence
- Direction: up, down, or stable
- Change from the latest observation
- A "insufficient data" state

At least three valid observations are required before a trend forecast is considered sufficient. Forecasting is descriptive and trend-based; it does not account for seasonality, causal interventions, capacity shocks, or model uncertainty beyond the reported R-squared.

### Explainability

The shared AI/ML insight panel presents:

- A named forecast scope
- Supporting forecast values
- Key contributing factors
- Suggested human-review actions
- Data-source label
- Limitations

The current insights are **prototype ML and explainable summaries**, not predictions generated by an external AI service. The bundled `@google/genai` dependency and Gemini environment placeholders do not mean that Gemini analysis is currently used for these dashboards.

## Data sources and provenance

NEXORA distinguishes data by origin instead of mixing records without attribution.

| Source | Meaning |
| --- | --- |
| Built-in synthetic | Files under `public/data/base-health-system/` used when no user or saved organiser dataset is available |
| Organiser CSV | A complete or mapped dataset imported by the organiser |
| Mixed CSV + synthetic | Uploaded tables combined with unreplaced built-in synthetic tables |
| Synthetic practice | Explicit practice dataset containing six countries and 2018 Q1 through 2024 Q4 |
| Demonstration | Preloaded facility-level sample operational records |
| User-entered | Records created or updated through the facility modules |

The health-system modules should only be interpreted as synthetic practice or organiser-supplied analysis according to the source label. Facility records are separately identified as demonstration or user-entered.

## CSV data import

Open **Import CSV Data** in the header or use the CSV importer in Settings.

CSV files can be:

- Selected together in one multi-file import
- Imported individually by table type
- Loaded as a synthetic practice bundle

The importer:

1. Detects table type from the filename or headers.
2. Parses the CSV with Papa Parse.
3. Attempts automatic canonical-column mapping.
4. Joins the supplied tables into analytical records.
5. Labels missing built-in tables appropriately.
6. Allows mapping review and correction in the importer.

### Canonical columns

#### `country.csv`

```text
country_id
country_name
iso_code
region
income_group
```

#### `date.csv`

```text
date_id
year
quarter
period
```

#### `fact_health_performance.csv`

```text
country_id
date_id
icu_occupancy_pct
ed_4hr_performance_pct
elective_wait_days
avg_length_of_stay_days
spending_per_capita
beds_per_1000
```

#### `health_system.csv`

```text
health_system_id
country_id
```

Additional health-system fields are accepted when present, but the fields above describe the minimum joining shape.

#### `workforce.csv`

```text
country_id
date_id
doctors_per_1000
nurses_per_1000
vacancy_rate_pct
burnout_index
```

The importer also recognises common column aliases, for example `country`, `nation`, or `country_name` for the canonical `country_name` field. Unrecognised headers can be reviewed and mapped in Settings.

## Using the application

### Start locally

```powershell
npm install
npm run dev
```

Open `http://localhost:3000`.

### Typical workflow

1. Start with the built-in synthetic health dataset or import organiser CSV data.
2. Open **Overview** to see macro health-system indicators and facility operational risks.
3. Review Section A modules for trends, capacity strain, pandemic recovery, and efficiency.
4. Use Section B modules to maintain medicines, procurement, waste, utilities, and resource coordination.
5. Record transfer requests, then keep their approval status with a named authorised reviewer.
6. Open **Reports** to filter and export the relevant subset as CSV.
7. Use **Settings** to inspect data provenance, reset demonstration records, or clear user-entered records.

## Local development

### Prerequisites

- Node.js 20.19+ or a compatible Node.js 22+ release
- npm or Bun
- A modern browser with IndexedDB support

### Installation

Using npm:

```powershell
npm install
npm run dev
```

Using Bun:

```powershell
bun install
bun run dev
```

The development server listens on port `3000` and is configured for network access.

### Type checking

```powershell
npm run lint
```

### Production build

```powershell
npm run build
npm run preview
```

The production bundle is written to `dist/`.

## Environment configuration

Normal application operation does not require an API key.

The repository includes `.env.example` for optional AI Studio metadata:

```text
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="MY_APP_URL"
```

Do not place production secrets in browser bundles. The current insight modules calculate values locally and do not call Gemini or another external model API.

## Project structure

```text
nexora/
|-- public/
|   `-- data/base-health-system/
|       |-- country.csv
|       |-- date.csv
|       |-- fact_health_performance.csv
|       |-- health_system.csv
|       `-- workforce.csv
|-- src/
|   |-- App.tsx                    # Application state and module routing
|   |-- components/
|   |   |-- Layout.tsx             # Navigation and responsive shell
|   |   |-- AiInsightPanel.tsx     # Shared explainable insight presentation
|   |   |-- CsvImporterPanel.tsx   # CSV upload and column mapping
|   |   |-- SourceLabel.tsx        # Data provenance/status labels
|   |   `-- modules/               # Dashboard and operational modules
|   |-- data/
|   |   `-- demonstrationData.ts   # Synthetic practice and facility demo records
|   |-- types/
|   |   `-- nexora.ts              # Domain types and data-state shapes
|   |-- utils/
|   |   |-- csvEngine.ts           # CSV detection, parsing, mapping, and joins
|   |   |-- mlForecast.ts          # Linear-regression forecast helper
|   |   |-- statistics.ts          # Summary statistics and CSV exports
|   |   `-- storage.ts             # IndexedDB/localStorage persistence
|   |-- index.css
|   `-- main.tsx
|-- index.html
|-- package.json
`-- vite.config.ts
```

## Available scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start Vite on port 3000 |
| `npm run build` | Create a production bundle |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run TypeScript type checking |
| `npm run clean` | Remove `dist/` and `server.js` |

## Reports and exports

The Reports module supports filters for:

- Country
- Pandemic phase
- Facility
- Reporting period
- Demonstration or user-entered source

Supported exports include:

- Country health-system records
- Medicine inventory records
- Clinical-waste records
- Water and electricity records
- Other operational views where export actions are displayed

Exported CSV files contain source labels so they can be distinguished from genuine organiser data during downstream use.

## Data persistence and privacy

NEXORA persists two browser state objects:

- `organiser_dataset`
- `operational_dataset`

Primary storage is IndexedDB using database `nexora_persistence_v1`. If IndexedDB is unavailable or throws, the application falls back to browser `localStorage`.

The bundled dataset can be restored after it is cleared. User operations can:

- Reset demonstration operational records
- Remove demonstration records
- Remove user-entered operational records
- Restore or replace country data

Data remains in the current browser profile. It is not automatically shared across devices or uploaded to a server.

## Limitations and governance

- NEXORA does not contain live clinical, operational, or procurement integrations.
- Demonstration and synthetic values must not be treated as real-world evidence.
- CSV joins and missing data can change the analytical sample.
- Linear trends are sensitive to sparse, uneven, or anomalous observations.
- Historical associations do not establish causation.
- Inventory alerts, waste estimates, and transfer matches are decision aids.
- Procurement and resource transfers require explicit human approval and verified authority.
- The browser stores data locally and may be cleared through browser settings.
- No production security, role-based access control, audit logging, encryption-at-rest boundary, or backup policy is implemented in the client-only prototype.

## Technology stack

- React 19
- TypeScript
- Vite
- Tailwind CSS
- Recharts
- Papa Parse
- Lucide React
- Motion
- IndexedDB / localStorage
- Linear regression and descriptive statistics implemented locally
