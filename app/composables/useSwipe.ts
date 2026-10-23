/**
 * Vuốt ngang để chuyển (tuần/tháng/ngày). Chỉ nhận vuốt nhanh, đủ dài và chủ yếu theo chiều ngang
 * để không cản việc cuộn dọc trang. Dùng: <div @touchstart.passive="sw.start" @touchend.passive="sw.end">
 */
export function useSwipe(onLeft: () => void, onRight: () => void) {
  let x = 0
  let y = 0
  let t = 0
  return {
    start(e: TouchEvent) {
      const p = e.touches[0]
      if (!p) return
      x = p.clientX
      y = p.clientY
      t = Date.now()
    },
    end(e: TouchEvent) {
      const p = e.changedTouches[0]
      if (!p) return
      const dx = p.clientX - x
      const dy = p.clientY - y
      if (Date.now() - t > 600 || Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (dx < 0) onLeft()
      else onRight()
    },
  }
}
