//go:build !windows

package layout

// LongPath — вне Windows коротких имён 8.3 нет: путь как есть.
func LongPath(p string) string { return p }
