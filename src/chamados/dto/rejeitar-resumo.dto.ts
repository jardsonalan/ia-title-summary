import { IsOptional, IsString, MaxLength } from "class-validator";

export class RejeitarResumoDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  motivo?: string;
}
