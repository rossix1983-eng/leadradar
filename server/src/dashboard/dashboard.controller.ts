import { Controller, Get } from "@nestjs/common";
import { DashboardService } from "./dashboard.service";

@Controller("dashboard")
export class DashboardController {
  constructor(private readonly service: DashboardService) {}

  @Get("kpis")
  kpis() {
    return this.service.kpis();
  }

  @Get("trends")
  trends() {
    return this.service.trends();
  }

  @Get("funnel")
  funnel() {
    return this.service.funnel();
  }

  @Get("platforms")
  platforms() {
    return this.service.platforms();
  }

  @Get("top-opportunities")
  top() {
    return this.service.topOpportunities();
  }

  @Get("recent-activity")
  recent() {
    return this.service.recentActivity();
  }
}
