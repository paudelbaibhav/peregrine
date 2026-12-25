#!/bin/sh
# every car of the traffic made again from its model, four at a time:  sh tools/traffic/all.sh
for p in kunai:kunai_s4 sabre:sabre_wrs_v2 khukuri:khukuri_rally kodachi:kodachi_r6 kaiken:kaiken_s3 tanto:tanto_s6 bodkin:bodkin_s nodachi:nodachi_t6; do echo "${p#*:}.glb cars/${p%%:*}_traffic.bin"; done | xargs -P 4 -L 1 node tools/traffic/make_cars.mjs
