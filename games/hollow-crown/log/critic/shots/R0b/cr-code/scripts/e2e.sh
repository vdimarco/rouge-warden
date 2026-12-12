cd /home/user/rouge-warden
export NODE_PATH=/opt/node-tools/node_modules
for n in gl render shimmer light ui audio anim-tool model-tool boot layout perf; do
  mkdir -p /home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/cr-code/$n
  s=$(date +%s)
  SHOTS=/home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/cr-code/$n timeout 1500 node qa/hollow-crown/$n.e2e.mjs > /home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/cr-code/$n.e2e.log 2>&1
  echo "$n rc=$? $(($(date +%s)-s))s" >> /home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/cr-code/e2e-summary.txt
done
echo DONE >> /home/user/rouge-warden/games/hollow-crown/log/critic/shots/R0b/cr-code/e2e-summary.txt
