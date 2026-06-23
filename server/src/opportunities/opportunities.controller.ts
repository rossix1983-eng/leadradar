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
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import {
  OpportunitiesService,
  ImportOpportunityInput,
} from "./opportunities.service";

@ApiTags("CRM")
@Controller("opportunities")
export class OpportunitiesController {
  constructor(private readonly service: OpportunitiesService) {}

  @Get()
  @ApiOperation({ summary: "Lister les opportunités du pipeline" })
  list() {
    return this.service.list();
  }

  // Declared before :id so "search" isn't captured as an id param.
  @Get("search")
  @ApiOperation({ summary: "Rechercher des opportunités (texte libre)" })
  search(@Query("q") q?: string) {
    return this.service.search(q ?? "");
  }

  // Promote a discovered opportunity into the CRM pipeline.
  @Post("import")
  @ApiOperation({
    summary: "Importer une opportunité détectée dans le pipeline CRM",
  })
  import(@Body() body: ImportOpportunityInput) {
    return this.service.importOpportunity(body);
  }

  @Get(":id")
  @ApiOperation({ summary: "Récupérer une opportunité par son identifiant" })
  async get(@Param("id") id: string) {
    const opp = await this.service.get(id);
    if (!opp) throw new NotFoundException();
    return opp;
  }

  @Patch(":id/stage")
  @ApiOperation({ summary: "Déplacer une opportunité vers une autre étape" })
  updateStage(@Param("id") id: string, @Body("stage") stage: string) {
    return this.service.updateStage(id, stage);
  }

  @Post(":id/notes")
  @ApiOperation({ summary: "Ajouter une note à une opportunité" })
  addNote(@Param("id") id: string, @Body("body") body: string) {
    return this.service.addNote(id, body);
  }

  @Post(":id/tasks")
  @ApiOperation({ summary: "Créer une tâche sur une opportunité" })
  addTask(
    @Param("id") id: string,
    @Body("title") title: string,
    @Body("dueDate") dueDate: string,
  ) {
    return this.service.addTask(id, title, dueDate);
  }

  @Patch(":id/tasks/:taskId")
  @ApiOperation({ summary: "Marquer une tâche comme faite / à faire" })
  setTaskDone(
    @Param("id") id: string,
    @Param("taskId") taskId: string,
    @Body("done") done: boolean,
  ) {
    return this.service.setTaskDone(id, taskId, done);
  }
}
