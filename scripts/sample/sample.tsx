import { render } from 'preact'
import '../../src/design/style.css'
import { SamplePage } from '../../src/sample/paper'
render(<>{[1, 2, 3, 4].map(n => <SamplePage n={n} />)}</>, document.getElementById('s')!)
const last = document.createElement('style'); last.textContent = '@page{size:640px 828px;margin:0!important}@media print{main{display:block}}'; document.body.append(last)
