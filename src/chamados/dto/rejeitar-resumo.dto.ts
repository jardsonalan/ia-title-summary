import { IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiSchema } from "@nestjs/swagger";

@ApiSchema({
  name: "RejeitarResumoDto",
  description: "Dados para rejeitar um resumo.",
})
export class RejeitarResumoDto {
  @ApiProperty()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
