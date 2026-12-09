import { IsString, MaxLength, MinLength } from "class-validator";
import { ApiPropertyOptional, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "ClassificarChamadoDto",
  description: "Dados para classificar um chamado.",
})
export class ClassificarChamadoDto {
  @ApiPropertyOptional()
  @IsString()
  @MinLength(10)
  @MaxLength(2000)
  texto!: string;
}
