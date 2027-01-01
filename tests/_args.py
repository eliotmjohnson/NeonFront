import os
# Chrome flags for every test: render on the Mac's GPU (Metal). Software rendering (SwiftShader) is several times
# slower and made the suite CPU-bound; NF_SOFTGL=1 switches back to it (e.g. on a machine without a GPU).
CHROME_ARGS = (['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if os.environ.get('NF_SOFTGL')
               else ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'])
