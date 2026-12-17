# Chinese Sale

A web application for running a Chinese auction, from gift discovery and ticket purchases to administration and lottery draws.

## About

Chinese Sale brings auction participants and organizers together in one web application. Visitors can browse gifts and categories, while registered users can buy tickets and view their purchases. The project also includes administrator and donor workflows for managing auction data, as well as lottery and winner features.

## Key Features

- Account registration, login, and role-based access.
- Gift catalog with search, category filtering, and gift details.
- Ticket purchasing, a personal area, and a development-only simulated payment flow.
- Administration for gifts, categories, donors, users, roles, purchases, and winners.
- Lottery drawing and winner-related API and UI workflows.

## Tech Stack

- **Backend:** C#, ASP.NET Core Web API, .NET 10, Entity Framework Core, SQL Server, AutoMapper, JWT bearer authentication, Serilog, and Swagger.
- **Frontend:** Angular 20, TypeScript, RxJS, PrimeNG, Angular CDK, and Bootstrap.
- **Tests:** xUnit and EF Core InMemory for the backend; Jasmine and Karma for Angular.

## Screenshots / Demo

See the [project setup and run walkthrough video](<./מדריך התקנת החבילות והרצת פרויקט מכירה סינית.mp4>).

## Getting Started

### Prerequisites

- .NET 10 SDK (the backend and backend tests target `net10.0`).
- Node.js and npm versions compatible with Angular 20. The repository does not pin a Node.js version.
- SQL Server or a compatible SQL Server instance for the API.
- Git.

### Installation

```powershell
git clone https://github.com/osnat-2/ChineseSale.git
Set-Location ChineseSale
dotnet restore backend\ApiProject\Project\Project.csproj
Set-Location frontend
npm ci
Set-Location ..
```

### Configuration

The API reads configuration from its `appsettings` files and standard ASP.NET Core environment variables. Set sensitive or machine-specific values in your environment or a secret manager; do not commit credentials.

| Environment variable | Description | Required | Default |
| --- | --- | --- | --- |
| `ConnectionStrings__DefaultConnection` | SQL Server connection string. | Yes | Development configuration is present in `appsettings*.json`; override it for your SQL Server instance. |
| `JWTSettings__SecretKey` | JWT signing secret; use a unique secret of at least 32 bytes. | Yes | Development settings contain a value; override it with a private secret kept outside source control. |
| `JWTSettings__Issuer` | Issuer expected by JWT validation. | Yes | Configured in `appsettings.json`. |
| `JWTSettings__Audience` | Audience expected by JWT validation. | Yes | Configured in `appsettings.json`. |
| `JWTSettings__ExpirationInMinutes` | Positive JWT lifetime in minutes. | Yes | Configured in `appsettings.json`. |
| `AllowedHosts` | Explicit, semicolon-separated API host names; wildcard hosts are rejected. | Yes | `localhost;127.0.0.1`. |

For a local PowerShell session, configure a database connection and signing secret before starting the API:

```powershell
$env:ConnectionStrings__DefaultConnection = "<your SQL Server connection string>"
$env:JWTSettings__SecretKey = "<a unique random secret of at least 32 bytes>"
```

Issuer, audience, and token lifetime can also be overridden with the environment variables above. The Angular API base URL is currently set in `frontend/src/app/services/httpService/http-service.ts` to `http://localhost:7142/api/`.

### Run in Development

Start the API from the repository root:

```powershell
dotnet run --project backend\ApiProject\Project\Project.csproj --launch-profile http
```

The launch profile serves the API on `http://localhost:7142` and `http://localhost:5023`. Swagger is available at `http://localhost:5023/swagger` while the API runs in Development.

In a second terminal, start Angular:

```powershell
Set-Location frontend
npm start
```

Open `http://localhost:4200`. The frontend calls the API at `http://localhost:7142/api/`.

### Development Demo Seed

On startup in the `Development` environment, after the built-in roles are seeded, the API inserts six active Hebrew categories, five fictional active donors, 15 active presents, and an open lottery dated 14 days from the current date. The built-in `User`, `Donor`, and `Admin` role definitions are seeded separately; no regular or admin accounts are created automatically. The demo seed does not create cards or winners. It skips entirely when any present already exists, including a soft-deleted present, and is committed in one database transaction.

The demo donor accounts share this development-only password: `DemoDonor2026!`. Their addresses use the `demo.donor<number>@chinesesale.example` pattern. Do not use this password outside a local development database.

Present images are copied from `backend/ApiProject/Project/SeedData/presents/` to the ignored `wwwroot/uploads/presents/` directory with generated local image URLs. The current source illustrations are reused even when an illustration does not match the seeded present.

To reset the development database and rerun the seed, stop the API, then run these commands from the repository root. The drop command deletes all database data; uploaded image files are not removed.

```powershell
dotnet ef database drop --force --project backend\ApiProject\Project\Project.csproj --startup-project backend\ApiProject\Project\Project.csproj --context AppDBContext
dotnet ef database update --project backend\ApiProject\Project\Project.csproj --startup-project backend\ApiProject\Project\Project.csproj --context AppDBContext
```

### Production Builds

Create a Release publish of the API and a production Angular build:

```powershell
dotnet publish backend\ApiProject\Project\Project.csproj --configuration Release --output backend\ApiProject\Project\publish
Set-Location frontend
npm run build
```

The Angular build uses the production configuration by default. Before hosting outside localhost, configure the API host, database, and JWT settings for the environment. The API currently permits browser origins on localhost port 4200, and the frontend API URL is hard-coded for localhost; both need to be updated for a different deployment.

## Usage

After both applications are running, browse to `/catalog` to explore gifts, `/login` to sign in, or `/personal-area` to view the signed-in user's area. Administrative screens are available under `/admin` to authorized users.

The public API includes a searchable gift list. For example, from PowerShell:

```powershell
curl.exe "http://localhost:7142/api/present/getAllPresents?search=books"
```

The API also exposes its interactive Swagger documentation at `http://localhost:5023/swagger` in Development.

## Project Structure

```text
.
├── backend/
│   └── ApiProject/
│       ├── Project/          ASP.NET Core API, services, data access, and migrations
│       ├── Project.Tests/    Backend tests
│       └── Project.sln       Backend solution
├── frontend/
│   ├── src/app/components/   Angular screens and UI components
│   ├── src/app/services/     Frontend API and application services
│   ├── package.json          Frontend dependencies and scripts
│   └── angular.json          Angular build, serve, and test configuration
├── .github/                  Project agents, skills, and coding instructions
├── ONBOARDING.md             Extended developer onboarding guide
├── plan.md                   Project phases, decisions, and work status
└── README.md
```

## Testing

Run backend tests from the repository root:

```powershell
dotnet test backend\ApiProject\Project.sln
```

Run Angular unit tests:

```powershell
Set-Location frontend
npm test
```

The frontend package does not define separate lint or formatting scripts.

## API Reference / Documentation

- Swagger UI: `http://localhost:5023/swagger` when running the API in Development.
- [ONBOARDING.md](./ONBOARDING.md): environment setup and development workflow.
- [plan.md](./plan.md): implementation phases, constraints, and project decisions.

## Contributing

Read [ONBOARDING.md](./ONBOARDING.md) and [plan.md](./plan.md) before making changes. Work on a focused branch, follow the project's phase and approval guidance, run the relevant backend or frontend tests, and submit a pull request describing the changes and validation performed.

## License

<!-- TODO: Add a LICENSE file and identify the project's license. -->
