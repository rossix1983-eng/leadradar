import { Controller, Get } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { DashboardService } from "./dashboard.service";

@ApiTags("Dashboard")
@Controller("dashboard")
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get("kpis")
  @ApiOperation({ summary: "Indicateurs clés (KPIs) du tableau de bord" })
  kpis() {
    return this.service.kpis();
  }

  @Get("trends")
  @ApiOperation({ summary: "Séries de tendances pour les graphiques" })
  trends() {
    return this.service.trends();
  }

  @Get("funnel")
  @ApiOperation({ summary: "Funnel commercial par étape" })
  funnel() {
    return this.service.funnel();
  }

  @Get("platforms")
  @ApiOperation({ summary: "Répartition des opportunités par plateforme" })
  platforms() {
    return this.service.platforms();
  }

  @Get("top-opportunities")
  @ApiOperation({ summary: "Meilleures opportunités par score d'intention" })
  top() {
    return this.service.topOpportunities();
  }

  @Get("recent-activity")
  @ApiOperation({ summary: "Activité récente du pipeline" })
  recent() {
    return this.service.recentActivity();
  }
}
