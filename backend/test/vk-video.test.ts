import test from 'node:test'
import assert from 'node:assert/strict'
import { vkVideo, vkEmbed } from '../../shared/vk-video.mjs'

test('VK player embeds only a validated public video identifier', () => {
  for (const url of ['https://vk.com/video-42_17', 'https://vkvideo.ru/video_ext.php?oid=-42&id=17&hd=2']) {
    assert.equal(vkVideo(url),'https://vkvideo.ru/video-42_17')
    assert.equal(vkEmbed(url),'https://vkvideo.ru/video_ext.php?oid=-42&id=17&autoplay=1')
  }
  for (const url of ['https://vk.com.fake.org/video1_2','http://vk.com/video1_2',
    'https://vk.com@evil.com/video1_2','<iframe src="https://vk.com/video1_2">',
    'https://vkvideo.ru/video0_2','https://vk.com/video_ext.php?oid=1&id=hello']) {
    assert.equal(vkEmbed(url),null)
  }
})
