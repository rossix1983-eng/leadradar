import {
  Controller,
  Get,
  NotFoundException,
  Param,
  StreamableFile,
} from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { StorageService } from "./storage.service";

@ApiTags("Storage")
@Controller("files")
export class StorageController {
  constructor(private readonly storage: StorageService) {}

  // Serves locally-stored objects. (MinIO returns presigned URLs that bypass
  // this route entirely.)
  @Get(":key")
  @ApiOperation({ summary: "Télécharger un fichier exporté" })
  async serve(@Param("key") key: string): Promise<StreamableFile> {
    let body: Buffer;
    try {
      body = await this.storage.get(key);
    } catch {
      throw new NotFoundException(`Fichier ${key} introuvable`);
    }
    return new StreamableFile(body, {
      type: key.endsWith(".csv")
        ? "text/csv; charset=utf-8"
        : "application/octet-stream",
    });
  }
}
