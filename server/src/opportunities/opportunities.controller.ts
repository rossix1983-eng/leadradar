import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from "@nestjs/common";
import {
  OpportunitiesService,
  ImportOpportunityInput,
} from "./opportunities.service";

@Controller("opportunities")
export class OpportunitiesController {
  constructor(private readonly service: OpportunitiesService) {}

  @Get()
  list() {
    return this.service.list();
  }

  // Declared before :id so "search" isn't captured as an id param.
  @Get("search")
  search(@Query("q") q?: string) {
    return this.service.search(q ?? "");
  }

  // Promote a discovered opportunity into the CRM pipeline.
  @Post("import")
  import(@Body() body: ImportOpportunityInput) {
    return this.service.importOpportunity(body);
  }

  @Get(":id")
  async get(@Param("id") id: string) {
    const opp = await this.service.get(id);
    if (!opp) throw new NotFoundException();
    return opp;
  }

  @Patch(":id/stage")
  updateStage(@Param("id") id: string, @Body("stage") stage: string) {
    return this.service.updateStage(id, stage);
  }

  @Post(":id/notes")
  addNote(@Param("id") id: string, @Body("body") body: string) {
    return this.service.addNote(id, body);
  }

  @Post(":id/tasks")
  addTask(
    @Param("id") id: string,
    @Body("title") title: string,
    @Body("dueDate") dueDate: string,
  ) {
    return this.service.addTask(id, title, dueDate);
  }

  @Patch(":id/tasks/:taskId")
  setTaskDone(
    @Param("id") id: string,
    @Param("taskId") taskId: string,
    @Body("done") done: boolean,
  ) {
    return this.service.setTaskDone(id, taskId, done);
  }
}
