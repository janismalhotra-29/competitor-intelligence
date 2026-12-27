import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import { AddWatchWordDto } from './dto/add-watch-word.dto.js';
import { WatchWordsService } from './watch-words.service.js';

@Controller('watch-words')
export class WatchWordsController {
  constructor(private readonly watchWords: WatchWordsService) {}

  @Get()
  findAll() {
    return this.watchWords.findAll();
  }

  @Post()
  add(@Body() dto: AddWatchWordDto) {
    return this.watchWords.add(dto.word);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.watchWords.remove(id);
  }
}
