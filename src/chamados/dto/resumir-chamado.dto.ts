import { IsOptional, IsString, MaxLength } from "class-validator";
import { ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "ResumirChamadoDto",
  description: "Dados para resumir um chamado.",
})
export class ResumirChamadoDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  texto?: string;
}
