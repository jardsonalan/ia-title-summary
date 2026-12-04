import {
  ArrayMaxSize,
  IsArray,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";

export class CorrigirResumoDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  titulo!: string;

  @IsString()
  @MinLength(40)
  @MaxLength(300)
  resumo!: string;

  @IsArray()
  @ArrayMaxSize(3)
  @IsString({ each: true })
  @MinLength(1, { each: true })
  @MaxLength(200, { each: true })
  pontosImportantes!: string[];
}
