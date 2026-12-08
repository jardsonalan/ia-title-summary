import { IsOptional, IsString, MaxLength } from "class-validator";

/**
 * Campos do POST /chamados/resumir.
 * Aceita JSON (só texto) ou multipart/form-data (texto + arquivo opcional).
 * A regra "texto ou arquivo" fica no service, porque o Multer entrega o arquivo à parte.
 * A descrição acessível de imagem é gerada pelo modelo, não enviada pelo cliente.
 */
export class ResumirChamadoDto {
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  texto?: string;
}
