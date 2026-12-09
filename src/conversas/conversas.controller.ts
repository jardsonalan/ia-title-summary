import {
    Body,
    Controller,
    Delete,
    Get,
    Param,
    Post,
    UseGuards,
} from '@nestjs/common';
import { EnviarMensagemDto } from '../ia/dto/enviar.dto';
import { ConversasRepository } from './conversas.repository';
import { ConversasService } from './conversas.service';
import { UsuarioAtualGuard } from '../usuarios/usuario-atual.guard';
import { ApiBearerAuth } from '@nestjs/swagger';

@UseGuards(UsuarioAtualGuard)
@Controller('conversas')
export class ConversasController {
    constructor(
        private readonly service: ConversasService,
        private readonly repository: ConversasRepository,
    ) { }

    @ApiBearerAuth()
    @Post()
    criar() {
        const conversation = this.service.criar();
        return { sessionId: conversation.id, expiraEmMinutos: 30 };
    }

    @ApiBearerAuth()
    @Post(':sessionId/mensagens')
    enviar(
        @Param('sessionId') sessionId: string,
        @Body() dto: EnviarMensagemDto,
    ) {
        return this.service.enviar(sessionId, dto.mensagem);
    }

    @ApiBearerAuth()
    @Get(':sessionId/mensagens')
    listar(@Param('sessionId') sessionId: string) {
        return this.repository.buscar(sessionId)?.mensagens ?? [];
    }

    @ApiBearerAuth()
    @Delete(':sessionId')
    excluir(@Param('sessionId') sessionId: string) {
        return { removida: this.repository.excluir(sessionId) };
    }
}