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
import { OpportunitiesService } from "./opportunities.service";
import {
  ImportOpportunityDto,
  UpdateStageDto,
  AddNoteDto,
  AddTaskDto,
  SetTaskDoneDto,
} from "./dto";

@ApiTags("CRM")
@Controller("opportunities")
export class OpportunitiesController {
  constructor(private readonly service: OpportunitiesService) {}

  @Get()
  @ApiOperation({ summary: "Lister les opportunités du pipeline" })
  list() {
    return this.service.list();
  }

  @Post("export")
  @ApiOperation({ summary: "Exporter les opportunités en CSV (stockage objet)" })
  exportCsv() {
    return this.service.exportCsv();
  }

  // Declared before :id so "search" isn't captured as an id param.
  @Get("search")
  @ApiOperation({ summary: "Rechercher des opportunités (texte libre)" })
  search(@Query("q") q?: string) {
    return this.service.search(q ?? "");
  }

  // Declared before :id so "semantic" isn't captured as an id param.
  @Get("semantic")
  @ApiOperation({ summary: "Recherche sémantique d'opportunités (intention)" })
  semantic(@Query("q") q?: string, @Query("limit") limit?: string) {
    return this.service.semanticSearch(q ?? "", limit ? Number(limit) : 10);
  }

  // Promote a discovered opportunity into the CRM pipeline.
  @Post("import")
  @ApiOperation({
    summary: "Importer une opportunité détectée dans le pipeline CRM",
  })
  import(@Body() body: ImportOpportunityDto) {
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
  updateStage(@Param("id") id: string, @Body() body: UpdateStageDto) {
    return this.service.updateStage(id, body.stage);
  }

  @Post(":id/notes")
  @ApiOperation({ summary: "Ajouter une note à une opportunité" })
  addNote(@Param("id") id: string, @Body() body: AddNoteDto) {
    return this.service.addNote(id, body.body);
  }

  @Post(":id/tasks")
  @ApiOperation({ summary: "Créer une tâche sur une opportunité" })
  addTask(@Param("id") id: string, @Body() body: AddTaskDto) {
    return this.service.addTask(id, body.title, body.dueDate);
  }

  @Patch(":id/tasks/:taskId")
  @ApiOperation({ summary: "Marquer une tâche comme faite / à faire" })
  setTaskDone(
    @Param("id") id: string,
    @Param("taskId") taskId: string,
    @Body() body: SetTaskDoneDto,
  ) {
    return this.service.setTaskDone(id, taskId, body.done);
  }
}
