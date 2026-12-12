export const MAX_MEDIA_SIZE_BYTES = 25 * 1024 * 1024
export const SUPPORTED_MEDIA_FILE = /\.(jpe?g|png|webp|avif|gif|bmp|mp4|webm)$/i

export const isVideoFile = (fileOrName) => {
  const name = typeof fileOrName === 'string' ? fileOrName : fileOrName?.name || ''
  return /\.(mp4|webm)$/i.test(name)
}
